import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.ts';

export type UserRecord = {
  id: string;
  email: string;
  name: string;
  countryCode: string;
  appData: Record<string, unknown> | null;
};

export class DatabaseStore {
  private readonly db: DatabaseSync;

  constructor(dataFile = resolve(config.DATA_DIR, 'shiftly.sqlite')) {
    mkdirSync(dirname(dataFile), { recursive: true });
    this.db = new DatabaseSync(dataFile);
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA foreign_keys = ON;
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        name TEXT NOT NULL,
        country_code TEXT NOT NULL,
        app_data TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
    const userColumns = this.db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>;
    if (!userColumns.some((column) => column.name === 'data_version')) {
      this.db.exec('ALTER TABLE users ADD COLUMN data_version INTEGER NOT NULL DEFAULT 1');
    }
    if (!userColumns.some((column) => column.name === 'google_sub')) {
      this.db.exec('ALTER TABLE users ADD COLUMN google_sub TEXT');
      this.db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_unique ON users(google_sub)');
    }
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      );
    `);
  }

  async check() {
    this.db.prepare('SELECT 1').get();
  }

  async disconnect() {
    this.db.close();
  }

  register(email: string, password: string, name: string, countryCode: string): { token: string; user: UserRecord } {
    const existing = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new AccountError('An account with this email already exists.', 409);

    const id = randomUUID();
    const now = new Date().toISOString();
    this.db.prepare(`
      INSERT INTO users (id, email, password_hash, name, country_code, app_data, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, email, hashPassword(password), name, countryCode, null, now, now);

    const user = this.getUserById(id)!;
    return { token: this.createSession(id), user };
  }

  login(email: string, password: string): { token: string; user: UserRecord } {
    const row = this.db.prepare(`
      SELECT id, email, password_hash, name, country_code, app_data
      FROM users WHERE email = ?
    `).get(email) as {
      id: string;
      email: string;
      password_hash: string;
      name: string;
      country_code: string;
      app_data: string | null;
    } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new AccountError('Email or password is incorrect.', 401);
    }
    return { token: this.createSession(row.id), user: this.toUser(row) };
  }

  googleLogin(identity: { sub: string; email: string; name: string }): { token: string; user: UserRecord } {
    let row = this.db.prepare(`
      SELECT id, email, name, country_code, app_data
      FROM users WHERE google_sub = ? OR email = ?
    `).get(identity.sub, identity.email) as {
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: string | null;
    } | undefined;

    if (!row) {
      const id = randomUUID();
      const now = new Date().toISOString();
      this.db.prepare(`
        INSERT INTO users (
          id, email, password_hash, name, country_code, app_data,
          google_sub, created_at, updated_at
        )
        VALUES (?, ?, ?, ?, 'US', NULL, ?, ?, ?)
      `).run(id, identity.email, `google:${identity.sub}`, identity.name, identity.sub, now, now);
      row = this.db.prepare(`
        SELECT id, email, name, country_code, app_data
        FROM users WHERE id = ?
      `).get(id) as typeof row;
    } else {
      this.db.prepare(`
        UPDATE users
        SET google_sub = COALESCE(google_sub, ?),
            name = CASE WHEN name = 'Shiftly user' THEN ? ELSE name END,
            updated_at = ?
        WHERE id = ?
      `).run(identity.sub, identity.name, new Date().toISOString(), row.id);
    }
    if (!row) throw new AccountError('Could not create or load the Google account.', 500);
    return { token: this.createSession(row.id), user: this.toUser(row) };
  }

  logout(token: string) {
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }

  getUserFromToken(token: string): UserRecord | null {
    const row = this.db.prepare(`
      SELECT u.id, u.email, u.name, u.country_code, u.app_data
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ?
    `).get(hashToken(token), new Date().toISOString()) as {
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: string | null;
    } | undefined;
    return row ? this.toUser(row) : null;
  }

  updateProfile(token: string, name: string, countryCode: string): UserRecord {
    const user = this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    this.db.prepare('UPDATE users SET name = ?, country_code = ?, updated_at = ? WHERE id = ?')
      .run(name, countryCode, new Date().toISOString(), user.id);
    return this.getUserById(user.id)!;
  }

  getData(token: string): Record<string, unknown> {
    const user = this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    return user.appData ?? {};
  }

  setData(token: string, data: Record<string, unknown>): Record<string, unknown> {
    const user = this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    this.db.prepare('UPDATE users SET app_data = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(data), new Date().toISOString(), user.id);
    return data;
  }

  async getDataWithVersion(token: string): Promise<{ data: Record<string, unknown>; version: number }> {
    const user = this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    const row = this.db.prepare('SELECT app_data, data_version FROM users WHERE id = ?')
      .get(user.id) as { app_data: string | null; data_version: number } | undefined;
    let data: Record<string, unknown> = {};
    if (row?.app_data) {
      try {
        data = JSON.parse(row.app_data) as Record<string, unknown>;
      } catch {
        data = {};
      }
    }
    return { data, version: Number(row?.data_version ?? 1) };
  }

  async setDataIfVersion(token: string, data: Record<string, unknown>, version: number): Promise<{ data: Record<string, unknown>; version: number }> {
    const user = this.getUserFromToken(token);
    if (!user) throw new AccountError('Your session is invalid. Sign in again.', 401);
    const row = this.db.prepare('SELECT data_version FROM users WHERE id = ?').get(user.id) as { data_version: number };
    const currentVersion = Number(row.data_version);
    if (version > 0 && version !== currentVersion) {
      throw new AccountError('This data changed elsewhere. Refresh and sync again.', 409);
    }
    const nextVersion = currentVersion + 1;
    this.db.prepare('UPDATE users SET app_data = ?, data_version = ?, updated_at = ? WHERE id = ?')
      .run(JSON.stringify(data), nextVersion, new Date().toISOString(), user.id);
    return { data, version: nextVersion };
  }

  async createPasswordReset(email: string): Promise<{ token: string; expiresAt: string } | null> {
    const row = this.db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (!row) return null;
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    this.db.prepare(`
      INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, used_at, created_at)
      VALUES (?, ?, ?, NULL, ?)
    `).run(hashToken(token), row.id, expiresAt, new Date().toISOString());
    return { token, expiresAt };
  }

  async resetPassword(token: string, password: string): Promise<boolean> {
    const row = this.db.prepare(`
      SELECT user_id FROM password_reset_tokens
      WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?
    `).get(hashToken(token), new Date().toISOString()) as { user_id: string } | undefined;
    if (!row) return false;
    this.db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .run(hashPassword(password), new Date().toISOString(), row.user_id);
    this.db.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE token_hash = ?')
      .run(new Date().toISOString(), hashToken(token));
    this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(row.user_id);
    return true;
  }

  async cleanupExpiredSessions(): Promise<void> {
    const now = new Date().toISOString();
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  }

  private getUserById(id: string): UserRecord | null {
    const row = this.db.prepare(`
      SELECT id, email, name, country_code, app_data FROM users WHERE id = ?
    `).get(id) as {
      id: string;
      email: string;
      name: string;
      country_code: string;
      app_data: string | null;
    } | undefined;
    return row ? this.toUser(row) : null;
  }

  private createSession(userId: string): string {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    this.db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
      .run(hashToken(token), userId, expiresAt);
    return token;
  }

  private toUser(row: {
    id: string;
    email: string;
    name: string;
    country_code: string;
    app_data: string | null;
  }): UserRecord {
    let appData: Record<string, unknown> | null = null;
    if (row.app_data) {
      try {
        appData = JSON.parse(row.app_data) as Record<string, unknown>;
      } catch {
        appData = null;
      }
    }
    return { id: row.id, email: row.email, name: row.name, countryCode: row.country_code, appData };
  }
}

export class AccountError extends Error {
  readonly statusCode: number;
  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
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
