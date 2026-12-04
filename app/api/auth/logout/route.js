import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { route } from '@/lib/server/http';
import { SESSION_COOKIE, clearSessionCookie, readSessionToken } from '@/lib/auth/session';
import { withService } from '@/lib/db/index';

export const runtime = 'nodejs';

export const POST = route(async () => {
  const store = await cookies();
  const session = await readSessionToken(store.get(SESSION_COOKIE)?.value);
  if (session?.jti && process.env.DATABASE_URL) {
    const expiresAt = session.exp ? new Date(session.exp * 1000) : new Date(Date.now() + 30 * 24 * 3600 * 1000);
    await withService((c) =>
      c.query(
        'insert into app_private.revoked_tokens(jti, expires_at) values ($1, $2) on conflict do nothing',
        [session.jti, expiresAt]
      )
    ).catch(() => {});
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(clearSessionCookie());
  return res;
}, { auth: false });
