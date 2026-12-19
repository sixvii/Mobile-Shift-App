import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { Pool } from 'pg';
import { config } from '../config.ts';
import { AccountError, type UserRecord } from './database.ts';

export class PostgresStore {
  private readonly pool: Pool;
  private initialized: Promise<void> | null = null;

  constructor(connectionString = config.DATABASE_URL) {
    if (!connectionString) throw new Error('DATABASE_URL is required for the PostgreSQL store.');
    this.pool = new Pool({
      connectionString,
      ssl: connectionString.includes('sslmode=require') ? { rejectUnauthorized: true } : undefined,
      max: 10,
    });
  }

  async check(): Promise<void> {
    await this.ensureInitialized();
    await this.pool.query('SELECT 1');
  }

  async disconnect(): Promise<void> {
    await this.pool.end();
  }

  async register(email: string, password: string, name: string, countryCode: string) {
    await this.ensureInitialized();
    const existing = await this.pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rowCount) throw new AccountError('An account with this email already exists.', 409);

    const id = randomUUID();
    const now = new Date();
    await this.pool.query(`
      INSERT INTO users (id, email, password_hash, name, country_code, app_data, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
    `, [id, email, hashPassword(password), name, countryCode, null, now]);

    const user = await this.getUserById(id);
    if (!user) throw new AccountError('Could not create the account.', 500);
    return { token: await this.createSession(id), user };
  }

  async login(email: string, password: string) {
    await this.ensureInitialized();
    const result = await this.pool.query<{
      id: string;
      email: string;
      password_hash: string;
      name: string;
      country_code: string;
      app_data: unknown;
    }>(`
      SELECT id, email, password_hash, name, country_code, app_data
      FROM users WHERE email = $1
    `, [email]);
    const row = result.rows[0];
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new AccountError('Email or password is incorrect.', 401);
    }
    return { token: await this.createSession(row.id), user: this.toUser(row) };
  }

  async googleLogin(identity: { sub: string; email: string; name: string }) {
    await this.ensureInitialized();
    const existing = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: unknown;
    }>(`
      SELECT id, email, name, country_code, app_data
      FROM users
      WHERE google_sub = $1 OR email = $2
    `, [identity.sub, identity.email]);
    let row = existing.rows[0];
    if (!row) {
      const id = randomUUID();
      await this.pool.query(`
        INSERT INTO users (
          id, email, password_hash, name, country_code, app_data,
          google_sub, created_at, updated_at
        )
        VALUES ($1, $2, $3, $4, 'US', '{}'::jsonb, $5, NOW(), NOW())
      `, [id, identity.email, `google:${identity.sub}`, identity.name, identity.sub]);
      row = (await this.pool.query<{
        id: string;
        email: string;
        name: string;
        country_code: string;
        app_data: unknown;
      }>(`
        SELECT id, email, name, country_code, app_data
        FROM users WHERE id = $1
      `, [id])).rows[0];
    } else {
      await this.pool.query(
        'UPDATE users SET google_sub = COALESCE(google_sub, $1), name = CASE WHEN name = $2 THEN $3 ELSE name END, updated_at = NOW() WHERE id = $4',
        [identity.sub, 'Shiftly user', identity.name, row.id],
      );
    }
    if (!row) throw new AccountError('Could not create or load the Google account.', 500);
    return { token: await this.createSession(row.id), user: this.toUser(row) };
  }

  async logout(token: string): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  }

  async getUserFromToken(token: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: unknown;
    }>(`
      SELECT u.id, u.email, u.name, u.country_code, u.app_data
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > NOW()
    `, [hashToken(token)]);
    return result.rows[0] ? this.toUser(result.rows[0]) : null;
  }

  async updateProfile(token: string, name: string, countryCode: string): Promise<UserRecord> {
    const user = await this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    await this.pool.query(
      'UPDATE users SET name = $1, country_code = $2, updated_at = NOW() WHERE id = $3',
      [name, countryCode, user.id],
    );
    const updated = await this.getUserById(user.id);
    if (!updated) throw new AccountError('Could not update your profile.', 500);
    return updated;
  }

  async getData(token: string): Promise<Record<string, unknown>> {
    const user = await this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    return user.appData ?? {};
  }

  async setData(token: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    const user = await this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    await this.pool.query(
      'UPDATE users SET app_data = $1::jsonb, updated_at = NOW() WHERE id = $2',
      [JSON.stringify(data), user.id],
    );
    return data;
  }

  async getDataWithVersion(token: string): Promise<{ data: Record<string, unknown>; version: number }> {
    await this.ensureInitialized();
    const user = await this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    const result = await this.pool.query<{ app_data: unknown; data_version: number }>(
      'SELECT app_data, data_version FROM users WHERE id = $1',
      [user.id],
    );
    const row = result.rows[0];
    const data = row?.app_data && typeof row.app_data === 'object'
      ? row.app_data as Record<string, unknown>
      : {};
    return { data, version: Number(row?.data_version ?? 1) };
  }

  async setDataIfVersion(token: string, data: Record<string, unknown>, version: number): Promise<{ data: Record<string, unknown>; version: number }> {
    const user = await this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const current = await client.query<{ data_version: number }>(
        'SELECT data_version FROM users WHERE id = $1 FOR UPDATE',
        [user.id],
      );
      const currentVersion = Number(current.rows[0]?.data_version ?? 1);
      if (version > 0 && version !== currentVersion) {
        await client.query('ROLLBACK');
        throw new AccountError('This data changed elsewhere. Refresh and sync again.', 409);
      }
      const nextVersion = currentVersion + 1;
      await client.query(
        'UPDATE users SET app_data = $1::jsonb, data_version = $2, updated_at = NOW() WHERE id = $3',
        [JSON.stringify(data), nextVersion, user.id],
      );
      await client.query('COMMIT');
      return { data, version: nextVersion };
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original conflict or database error.
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async createPasswordReset(email: string): Promise<{ token: string; expiresAt: string } | null> {
    await this.ensureInitialized();
    const result = await this.pool.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user) return null;
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    await this.pool.query(
      'INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [hashToken(token), user.id, expiresAt],
    );
    return { token, expiresAt };
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    await this.ensureInitialized();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const reset = await client.query<{ user_id: string }>(`
        SELECT user_id FROM password_reset_tokens
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > NOW()
        FOR UPDATE
      `, [hashToken(token)]);
      const user = reset.rows[0];
      if (!user) {
        await client.query('ROLLBACK');
        return false;
      }
      await client.query(
        'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
        [hashPassword(password), user.user_id],
      );
      await client.query(
        'UPDATE password_reset_tokens SET used_at = NOW() WHERE token_hash = $1',
        [hashToken(token)],
      );
      await client.query('DELETE FROM sessions WHERE user_id = $1', [user.user_id]);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async cleanupExpiredSessions(): Promise<void> {
    await this.pool.query('DELETE FROM sessions WHERE expires_at <= NOW()');
    await this.pool.query('DELETE FROM password_reset_tokens WHERE expires_at <= NOW() AND used_at IS NULL');
  }

  private ensureInitialized(): Promise<void> {
    if (!this.initialized) {
      this.initialized = this.pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY,
          email VARCHAR(320) NOT NULL,
          password_hash VARCHAR(255) NOT NULL,
          name VARCHAR(120) NOT NULL,
          country_code VARCHAR(3) NOT NULL,
          app_data JSONB,
          data_version BIGINT NOT NULL DEFAULT 1,
          google_sub VARCHAR(255),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique ON users(email);
        CREATE TABLE IF NOT EXISTS sessions (
          token_hash TEXT PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL
        );
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
          token_hash TEXT PRIMARY KEY,
          user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          expires_at TIMESTAMPTZ NOT NULL,
          used_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        ALTER TABLE users ADD COLUMN IF NOT EXISTS app_data JSONB NOT NULL DEFAULT '{}'::jsonb;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS data_version BIGINT NOT NULL DEFAULT 1;
        ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub VARCHAR(255);
        CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique ON users(google_sub) WHERE google_sub IS NOT NULL;
      `).then(() => undefined);
    }
    return this.initialized;
  }

  private async createSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    await this.pool.query(
      'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, NOW() + INTERVAL \'30 days\')',
      [hashToken(token), userId],
    );
    return token;
  }

  private async getUserById(id: string): Promise<UserRecord | null> {
    const result = await this.pool.query<{
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: unknown;
    }>('SELECT id, email, name, country_code, app_data FROM users WHERE id = $1', [id]);
    return result.rows[0] ? this.toUser(result.rows[0]) : null;
  }

  private toUser(row: {
    id: string;
    email: string;
    name: string;
    country_code: string;
    app_data: unknown;
  }): UserRecord {
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      countryCode: row.country_code,
      appData: row.app_data && typeof row.app_data === 'object'
        ? row.app_data as Record<string, unknown>
        : null,
    };
  }
}

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password: string, encoded: string): boolean {
  const parts = encoded.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const salt = parts[1];
  const expected = parts[2];
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, 'hex');
  return expectedBuffer.length === actual.length && timingSafeEqual(actual, expectedBuffer);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
