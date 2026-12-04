import { NextResponse } from 'next/server';
import { verifyLocalToken } from '@/lib/auth/magic';
import { createSessionToken, sessionCookie, safeNext } from '@/lib/auth/session';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req) {
  const url = new URL(req.url);
  const base = process.env.APP_URL || url.origin;
  const r = await verifyLocalToken(url.searchParams.get('token'));
  if (!r) return NextResponse.redirect(new URL('/signin?error=expired', base));
  const res = NextResponse.redirect(new URL(safeNext(r.next), base));
  res.cookies.set(sessionCookie(await createSessionToken(r.user)));
  return res;
}
