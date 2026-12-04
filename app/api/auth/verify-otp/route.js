import { NextResponse } from 'next/server';
import { route, json, rateLimit, clientIp, readJson } from '@/lib/server/http';
import { verifySupabasePhoneOtp, parseIdentifier } from '@/lib/auth/magic';
import { createSessionToken, sessionCookie, safeNext } from '@/lib/auth/session';

export const runtime = 'nodejs';

export const POST = route(async ({ req }) => {
  rateLimit(`login-otp:${clientIp(req)}`, 10, 10 * 60 * 1000);
  const body = await readJson(req, 16 * 1024).catch((err) => {
    if (err?.status === 413 || err?.status === 408) throw err;
    return {};
  });
  const parsedId = parseIdentifier(body.phone);
  if (parsedId) rateLimit(`login-otp-id:${parsedId.value}`, 6, 10 * 60 * 1000);
  const user = await verifySupabasePhoneOtp(body.phone, body.token);
  if (!user) return json({ ok: false, error: 'Invalid or expired code.' }, 400);
  const res = NextResponse.json({ ok: true, next: safeNext(body.next), user });
  res.cookies.set(sessionCookie(await createSessionToken(user)));
  return res;
}, { auth: false });
