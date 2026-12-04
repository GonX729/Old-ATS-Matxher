// Postgres access. User-facing queries run inside withUser(), which switches to the
// `authenticated` role and sets the JWT subject so row-level security applies —
// the same mechanism Supabase uses. Server code also filters by user_id explicitly.
import pg from 'pg';

let pool;
export function getPool() {
  if (!pool) {
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
    pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL_MAX || 5) });
  }
  return pool;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s) => UUID.test(String(s));

export async function withUser(userId, fn) {
  if (!isUuid(userId)) throw new Error('invalid user');
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query("select set_config('request.jwt.claims', $1, true), set_config('request.jwt.claim.sub', $2, true)", [JSON.stringify({ sub: userId, role: 'authenticated' }), userId]);
    await client.query('set local role authenticated');
    const out = await fn(client);
    await client.query('commit');
    return out;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Server-privileged access for auth tokens and the job-analysis cache only. */
export async function withService(fn) {
  const client = await getPool().connect();
  try { return await fn(client); } finally { client.release(); }
}

export async function closePool() { if (pool) { await pool.end(); pool = undefined; } }
