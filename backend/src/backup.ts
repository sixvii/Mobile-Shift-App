import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { config } from './config.ts';

if (!config.DATABASE_URL) throw new Error('DATABASE_URL is required for backup.');

await mkdir('.backups', { recursive: true });
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const output = join('.backups', `shiftly-${timestamp}.dump`);

const child = spawn('pg_dump', ['--format=custom', '--no-owner', '--file', output, config.DATABASE_URL], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => {
  if (code === 0) console.log(`Backup written to ${output}`);
  else process.exitCode = code ?? 1;
});
