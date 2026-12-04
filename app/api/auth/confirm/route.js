// Supabase email OTP confirmation. Configure Supabase "Magic Link" and "Confirm signup" email templates to link to:
//   {{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/continue
import { NextResponse } from 'next/server';
import { verifySupabaseOtp } from '@/lib/auth/magic';
import { createSessionToken, sessionCookie, safeNext } from '@/lib/auth/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ALLOWED_TYPES = new Set(['signup', 'email', 'magiclink', 'recovery', 'email_change']);

export async function GET(req) {
  const url = new URL(req.url);
  const base = process.env.APP_URL || url.origin;
  const tokenHash = url.searchParams.get('token_hash');
  const rawType = url.searchParams.get('type') || 'email';
  const type = ALLOWED_TYPES.has(rawType) ? rawType : null;
  const user = tokenHash && type
    ? await verifySupabaseOtp(tokenHash, type).catch(() => null)
    : null;
  if (!user) return NextResponse.redirect(new URL('/signin?error=expired', base));
  const res = NextResponse.redirect(new URL(safeNext(url.searchParams.get('next')), base));
  res.cookies.set(sessionCookie(await createSessionToken(user)));
  return res;
}
