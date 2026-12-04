import { NextResponse } from 'next/server';
import { route, json, rateLimit, clientIp, readJson } from '@/lib/server/http';
import { quickSignIn, parseIdentifier } from '@/lib/auth/magic';
import { createSessionToken, sessionCookie } from '@/lib/auth/session';

export const runtime = 'nodejs';

export const POST = route(async ({ req }) => {
  rateLimit(`login:${clientIp(req)}`, 10, 10 * 60 * 1000);
  const body = await readJson(req, 16 * 1024).catch((err) => {
    if (err?.status === 413 || err?.status === 408) throw err;
    return {};
  });
  const parsedId = parseIdentifier(body.identifier ?? body.email);
  if (parsedId) rateLimit(`login-id:${parsedId.value}`, 5, 10 * 60 * 1000);
  const appUrl = process.env.APP_URL || new URL(req.url).origin;
  const r = await quickSignIn(body.identifier ?? body.email, body.next, appUrl);
  if (!r.ok) return json(r, 400);
  if (r.delivery === 'instant') {
    const res = NextResponse.json({ ok: true, delivery: 'instant', next: r.next, user: r.user });
    res.cookies.set(sessionCookie(await createSessionToken(r.user)));
    return res;
  }
  return json(r, 200);
}, { auth: false });
