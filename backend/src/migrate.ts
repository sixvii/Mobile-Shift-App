import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { Pool } from 'pg';
import { config } from './config.ts';

if (!config.DATABASE_URL) {
  console.log('No DATABASE_URL configured; using local SQLite fallback.');
  process.exit(0);
}

const pool = new Pool({
  connectionString: config.DATABASE_URL,
  ssl: config.DATABASE_URL.includes('sslmode=require') ? { rejectUnauthorized: true } : undefined,
});

const here = dirname(fileURLToPath(import.meta.url));
const migration = await readFile(join(here, '..', 'src', 'migrations', '001_initial.sql'), 'utf8');
await pool.query(migration);
await pool.end();
console.log('PostgreSQL migrations completed.');
