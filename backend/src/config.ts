import { z } from 'zod';

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:8081'),
  DATA_DIR: z.string().default('.data'),
  DATABASE_URL: z.string().url().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  FRONTEND_URL: z.string().url().optional(),
  GOOGLE_CLIENT_IDS: z.string().optional(),
  TRUST_PROXY: z.enum(['true', 'false']).default('false'),
});

const parsedConfig = configSchema.safeParse(process.env);

if (!parsedConfig.success) {
  const issues = parsedConfig.error.issues
    .map((issue) => `${issue.path.join('.') || 'environment'}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid backend configuration: ${issues}`);
}

export const config = {
  ...parsedConfig.data,
  corsOrigins: parsedConfig.data.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
  isProduction: parsedConfig.data.NODE_ENV === 'production',
  trustProxy: parsedConfig.data.TRUST_PROXY === 'true',
  googleClientIds: (parsedConfig.data.GOOGLE_CLIENT_IDS ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean),
};

if (config.isProduction) {
  if (!config.DATABASE_URL) throw new Error('DATABASE_URL is required in production.');
  if (!config.googleClientIds.length) throw new Error('GOOGLE_CLIENT_IDS is required in production.');
  if (!config.RESEND_API_KEY) throw new Error('RESEND_API_KEY is required in production.');
  if (!config.EMAIL_FROM) throw new Error('EMAIL_FROM is required in production.');
  if (!config.FRONTEND_URL) throw new Error('FRONTEND_URL is required in production.');
  if (!config.corsOrigins.length || config.corsOrigins.includes('http://localhost:8081')) {
    throw new Error('CORS_ORIGINS must contain the production frontend HTTPS origin.');
  }
  if (config.corsOrigins.some((origin) => !origin.startsWith('https://'))) {
    throw new Error('Production CORS origins must use HTTPS.');
  }
}
