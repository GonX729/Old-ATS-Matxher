#!/usr/bin/env node
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();
const url = process.argv[2] || process.env.DATABASE_URL;
if (!url) { console.error('DATABASE_URL is not set'); process.exit(1); }
const client = new pg.Client({
  connectionString: url,
});
await client.connect();
await client.query('select pg_advisory_lock(38214, 19102)');
await client.query('create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())');
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');
for (const f of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
  const done = await client.query('select 1 from public.schema_migrations where name = $1', [f]);
  if (done.rowCount) continue;
  await client.query('begin');
  try {
    await client.query(await readFile(path.join(dir, f), 'utf8'));
    await client.query('insert into public.schema_migrations(name) values ($1)', [f]);
    await client.query('commit');
    console.log(`applied ${f}`);
  } catch (e) {
    await client.query('rollback');
    console.error(`failed ${f}: ${e.message}`);
    process.exit(1);
  }
}
await client.end();
console.log('migrations up to date');
