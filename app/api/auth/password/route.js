import { NextResponse } from 'next/server';
import { route, json, rateLimit, clientIp, readJson } from '@/lib/server/http';
import { passwordSignIn } from '@/lib/auth/magic';
import { createSessionToken, sessionCookie, safeNext } from '@/lib/auth/session';

export const runtime = 'nodejs';

export const POST = route(async ({ req }) => {
  rateLimit(`login-pw:${clientIp(req)}`, 15, 10 * 60 * 1000);
  const body = await readJson(req, 16 * 1024).catch((err) => {
    if (err?.status === 413 || err?.status === 408) throw err;
    return {};
  });
  const id = String(body.identifier ?? body.email ?? '').trim().toLowerCase();
  if (id) rateLimit(`login-pw-id:${id}`, 10, 10 * 60 * 1000);
  const appUrl = process.env.APP_URL || new URL(req.url).origin;
  const r = await passwordSignIn(body.identifier ?? body.email, body.password, body.mode, { next: body.next, appUrl });
  if (!r.ok) return json(r, 400);
  if (r.delivery === 'confirm') return json(r, 200);
  const res = NextResponse.json({ ok: true, user: r.user, next: safeNext(body.next) });
  res.cookies.set(sessionCookie(await createSessionToken(r.user)));
  return res;
}, { auth: false });
