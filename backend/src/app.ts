import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import Fastify from 'fastify';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { config } from './config.ts';
import { AccountError, DatabaseStore, type UserRecord } from './lib/database.ts';
import { PostgresStore } from './lib/postgres.ts';
import { verifyGoogleIdToken } from './lib/google.ts';

type DatabaseLifecycle = {
  check: () => Promise<unknown>;
  disconnect: () => Promise<unknown>;
};

type AccountStore = DatabaseLifecycle & {
  register: (email: string, password: string, name: string, countryCode: string) => Promise<{ token: string; user: UserRecord }>;
  login: (email: string, password: string) => Promise<{ token: string; user: UserRecord }>;
  logout: (token: string) => Promise<void>;
  getUserFromToken: (token: string) => Promise<UserRecord | null>;
  updateProfile: (token: string, name: string, countryCode: string) => Promise<UserRecord>;
  getData: (token: string) => Promise<Record<string, unknown>>;
  setData: (token: string, data: Record<string, unknown>) => Promise<Record<string, unknown>>;
  getDataWithVersion: (token: string) => Promise<{ data: Record<string, unknown>; version: number }>;
  setDataIfVersion: (token: string, data: Record<string, unknown>, version: number) => Promise<{ data: Record<string, unknown>; version: number }>;
  createPasswordReset: (email: string) => Promise<{ token: string; expiresAt: string } | null>;
  resetPassword: (token: string, password: string) => Promise<boolean>;
  cleanupExpiredSessions: () => Promise<void>;
  googleLogin: (identity: { sub: string; email: string; name: string }) => Promise<{ token: string; user: UserRecord }>;
};

export function buildApp(database: AccountStore = (config.DATABASE_URL ? new PostgresStore() : new DatabaseStore() as unknown as AccountStore)) {
  const app = Fastify({
    logger: { level: config.LOG_LEVEL },
    trustProxy: config.trustProxy,
  });

  void app.register(helmet);
  void app.register(rateLimit, {
    max: config.isProduction ? 100 : 1000,
    timeWindow: '1 minute',
  });
  void app.register(cors, {
    origin: (origin, callback) => {
      const allowed = !origin
        || config.corsOrigins.includes(origin)
        || /^https:\/\/(?:[a-z0-9-]+--)?kingiqc-shift-app(?:--[a-z0-9-]+)?\.expo\.app$/.test(origin);
      callback(null, allowed);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/ready', async (request, reply) => {
    try {
      await database.check();
      return { status: 'ready' };
    } catch (error) {
      request.log.error({ err: error }, 'Database readiness check failed');
      return reply.code(503).send({ status: 'not_ready' });
    }
  });

  app.post('/api/auth/register', async (request, reply) => {
    const schema = z.object({
      email: z.string().email().max(320),
      password: z.string().min(8).max(128),
      name: z.string().trim().min(1).max(120).optional(),
      countryCode: z.string().trim().min(2).max(3).default('US'),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid registration details.' });

    try {
      const email = parsed.data.email.toLowerCase();
      const name = parsed.data.name ?? email.split('@')[0] ?? 'Shiftly user';
      const result = await database.register(email, parsed.data.password, name, parsed.data.countryCode);
      return reply.code(201).send({ token: result.token, user: publicUser(result.user) });
    } catch (error) {
      return accountError(reply, error);
    }
  });

  app.post('/api/auth/login', async (request, reply) => {
    const schema = z.object({ email: z.string().email(), password: z.string().min(1).max(128) });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid email or password.' });
    try {
      const result = await database.login(parsed.data.email.toLowerCase(), parsed.data.password);
      return { token: result.token, user: publicUser(result.user) };
    } catch (error) {
      return accountError(reply, error);
    }
  });

  app.post('/api/auth/google', async (request, reply) => {
    const parsed = z.object({ idToken: z.string().min(1).max(8192) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'A valid Google identity token is required.' });
    try {
      const identity = await verifyGoogleIdToken(parsed.data.idToken);
      const result = await database.googleLogin(identity);
      return { token: result.token, user: publicUser(result.user) };
    } catch (error) {
      if (error instanceof AccountError) return accountError(reply, error);
      request.log.warn({ err: error }, 'Google sign-in failed');
      return reply.code(401).send({ error: error instanceof Error ? error.message : 'Google sign-in failed.' });
    }
  });

  app.post('/api/auth/logout', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (token) await database.logout(token);
    return reply.code(204).send();
  });

  app.post('/api/auth/password-reset/request', async (request, reply) => {
    const parsed = z.object({ email: z.string().email().max(320) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Enter a valid email address.' });

    const reset = await database.createPasswordReset(parsed.data.email.toLowerCase());
    if (reset && config.RESEND_API_KEY && config.EMAIL_FROM) {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: config.EMAIL_FROM,
          to: parsed.data.email,
          subject: 'Reset your Shiftly password',
          text: config.FRONTEND_URL
            ? `Reset your password: ${config.FRONTEND_URL}/welcome?resetToken=${encodeURIComponent(reset.token)}`
            : `Use this reset token in the app: ${reset.token}`,
        }),
      });
      if (!response.ok) request.log.error({ status: response.status }, 'Password reset email delivery failed');
    }
    return { message: 'If that account exists, password reset instructions have been sent.' };
  });

  app.post('/api/auth/password-reset/confirm', async (request, reply) => {
    const parsed = z.object({
      token: z.string().min(32).max(128),
      password: z.string().min(8).max(128),
    }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid reset details.' });
    const reset = await database.resetPassword(parsed.data.token, parsed.data.password);
    if (!reset) return reply.code(400).send({ error: 'Reset link is invalid or expired.' });
    return { message: 'Password updated. Sign in with your new password.' };
  });

  app.get('/api/me', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (!token) return reply.code(401).send({ error: 'Authentication required.' });
    const user = await database.getUserFromToken(token);
    if (!user) return reply.code(401).send({ error: 'Your session is invalid. Sign in again.' });
    return { user: publicUser(user) };
  });

  app.patch('/api/me', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (!token) return reply.code(401).send({ error: 'Authentication required.' });
    const schema = z.object({
      name: z.string().trim().min(1).max(120),
      countryCode: z.string().trim().min(2).max(3),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid profile details.' });
    try {
      const user = await database.updateProfile(token, parsed.data.name, parsed.data.countryCode);
      return { user: publicUser(user) };
    } catch (error) {
      return accountError(reply, error);
    }
  });

  app.get('/api/me/data', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (!token) return reply.code(401).send({ error: 'Authentication required.' });
    try {
      const result = await database.getDataWithVersion(token);
      return { data: result.data, version: result.version };
    } catch (error) {
      return accountError(reply, error);
    }
  });

  app.put('/api/me/data', async (request, reply) => {
    const token = bearerToken(request.headers.authorization);
    if (!token) return reply.code(401).send({ error: 'Authentication required.' });
    const schema = z.object({
      data: z.record(z.string(), z.unknown()),
      version: z.number().int().positive().optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid sync data.' });
    try {
      const result = await database.setDataIfVersion(token, parsed.data.data, parsed.data.version ?? 0);
      return { data: result.data, version: result.version };
    } catch (error) {
      return accountError(reply, error);
    }
  });

  app.addHook('onClose', async () => {
    clearInterval(sessionCleanupTimer);
    await database.disconnect();
  });

  const sessionCleanupTimer = setInterval(() => {
    void database.cleanupExpiredSessions().catch((error) => {
      app.log.error({ err: error }, 'Session cleanup failed');
    });
  }, 60 * 60 * 1000);
  sessionCleanupTimer.unref();

  return app;
}

function bearerToken(header: string | undefined): string | null {
  if (!header?.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function publicUser(user: UserRecord) {
  return { id: user.id, email: user.email, name: user.name, countryCode: user.countryCode };
}

function accountError(reply: FastifyReply, error: unknown) {
  if (error instanceof AccountError) return reply.code(error.statusCode).send({ error: error.message });
  throw error;
}
