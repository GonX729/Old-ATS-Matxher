// App session: a signed, httpOnly cookie holding the user ID. Both sign-in methods
// (local dev magic link, Supabase email OTP) end by issuing this cookie.
import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';

export const SESSION_COOKIE = 'rd_session';
const MAX_AGE = 60 * 60 * 24 * 30;

function key() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (32+ characters)');
  return new TextEncoder().encode(s);
}

function isSecureCookie() {
  return process.env.NODE_ENV === 'production' && !/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]+)?\/?$/.test(process.env.APP_URL || '');
}

export async function createSessionToken(user) {
  return new SignJWT({ email: user.email })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setJti(crypto.randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(key());
}

export async function readSessionToken(token) {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ['HS256'] });
    if (!payload.sub) return null;
    return { id: payload.sub, email: payload.email, jti: payload.jti || null, exp: payload.exp || null };
  } catch { return null; }
}

export function sessionCookie(token) {
  return { name: SESSION_COOKIE, value: token, httpOnly: true, sameSite: 'lax', secure: isSecureCookie(), path: '/', maxAge: MAX_AGE };
}

export function clearSessionCookie() {
  return { name: SESSION_COOKIE, value: '', httpOnly: true, sameSite: 'lax', secure: isSecureCookie(), path: '/', maxAge: 0 };
}

export { safeNext } from './redirect.js';
