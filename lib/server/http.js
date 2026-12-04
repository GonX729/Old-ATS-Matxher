import { isIP } from 'node:net';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { SESSION_COOKIE, readSessionToken } from '../auth/session.js';
import { withService } from '../db/index.js';
import { HttpError } from './errors.js';
import { AIError } from '../ai/errors.js';
import { log } from './log.js';

export async function currentUser() {
  const store = await cookies();
  const session = await readSessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  if (session.jti && process.env.DATABASE_URL) {
    const revoked = await withService((c) =>
      c.query('select 1 from app_private.revoked_tokens where jti = $1 and expires_at > now()', [session.jti])
    ).catch(() => null);
    if (revoked?.rowCount) return null;
  }
  return session;
}

export async function readJson(req, maxBytes = 256 * 1024) {
  const bounded = await boundedBody(req, maxBytes);
  try {
    return await bounded.json();
  } catch {
    throw new HttpError(400, 'Invalid JSON request body.');
  }
}

export const json = (data, status = 200) => NextResponse.json(data, { status });

/**
 * Wraps a route handler: auth, CSRF header check on mutations, and consistent errors.
 * Mutating requests must carry `x-requested-with: roledraft` (a custom header that a
 * cross-site form cannot send without a CORS preflight).
 */
export function route(handler, { auth = true } = {}) {
  return async (req, ctx) => {
    try {
      if (!['GET', 'HEAD'].includes(req.method) && req.headers.get('x-requested-with') !== 'roledraft') return json({ error: 'Missing request header.' }, 403);
      const user = await currentUser();
      if (auth && !user) return json({ error: 'Please sign in.' }, 401);
      const params = ctx?.params ? await ctx.params : {};
      return await handler({ req, user, params });
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, ...e.extra }, e.status);
      if (e instanceof AIError) {
        log('ai_failure', { code: e.code, status: e.status });
        const msg = e.code === 'not_configured' ? 'AI is not configured on this server.' : e.message;
        return json({ error: `${msg} Nothing was changed.`, code: e.code, retryable: e.retryable }, e.code === 'rate_limited' ? 429 : 502);
      }
      if (e instanceof ZodError) return json({ error: 'Invalid request.' }, 400);
      log('server_error', { message: e.message?.slice(0, 200), name: e.name });
      return json({ error: 'Something went wrong on our side. Nothing was changed — please try again.' }, 500);
    }
  };
}

const buckets = new Map();
const MAX_BUCKETS = 10000;
let nextSweep = 0;

export function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  if (now >= nextSweep) {
    for (const [id, bucket] of buckets) {
      if (bucket.reset <= now) buckets.delete(id);
    }
    nextSweep = now + 60000;
  }
  let bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    if (!bucket && buckets.size >= MAX_BUCKETS) throw new HttpError(429, 'Too many requests. Please try again.');
    bucket = { n: 0, reset: now + windowMs };
    buckets.set(key, bucket);
  }
  if (bucket.n >= limit) throw new HttpError(429, 'Too many requests. Please wait a few minutes and try again.');
  bucket.n++;
}

export function clientIp(req) {
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const ip = header ? req.headers.get(header)?.trim() : null;
  return ip && isIP(ip) ? ip : 'unknown';
}

export async function boundedBody(req, maxBytes) {
  const tooLarge = () => new HttpError(413, 'The request body is too large.');
  if (Number(req.headers.get('content-length')) > maxBytes) throw tooLarge();
  if (!req.body) return req;

  const reader = req.body.getReader();
  const chunks = [];
  let size = 0;
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    void reader.cancel().catch(() => {});
  }, 15000);
  let complete = false;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw tooLarge();
      chunks.push(value);
    }
    if (timedOut) throw new HttpError(408, 'The request body took too long.');
    if (req.signal.aborted) throw new HttpError(400, 'The request was interrupted.');
    complete = true;
    return new Request(req.url, {
      method: req.method,
      headers: req.headers,
      body: Buffer.concat(chunks, size),
    });
  } finally {
    clearTimeout(timeout);
    if (!complete) void reader.cancel().catch(() => {});
  }
}
