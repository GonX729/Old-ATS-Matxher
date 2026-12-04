// Email magic-link sign-in.
//  AUTH_PROVIDER=supabase: Supabase Auth sends the email; /api/auth/confirm verifies token_hash.
//  AUTH_PROVIDER=local (default in dev): tokens stored in app_private.login_tokens; the link is
//  shown on screen as a "dev mailbox" because no email is sent. Refused in production.
import crypto from 'node:crypto';
import { withService } from '../db/index.js';
import { safeNext } from './session.js';

export const authProvider = () => process.env.AUTH_PROVIDER || 'local';

function localLoginAllowed() {
  if (process.env.NODE_ENV !== 'production') return true;
  if (process.env.ALLOW_DEV_LOGIN !== '1') return false;
  try {
    const url = new URL(process.env.APP_URL);
    return url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const PHONE = /^\+?\d{10,15}$/;
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored || '').split(':');
  if (!salt || !hash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

export async function passwordSignIn(emailRaw, passwordRaw, mode = 'signin', { next = '/', appUrl = '' } = {}) {
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, error: 'Enter a valid email address.' };
  const password = String(passwordRaw || '');
  if (password.length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };

  if (authProvider() === 'supabase') {
    const { createClient } = await import('@supabase/supabase-js');
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    if (mode === 'signup') {
      const options = appUrl ? { emailRedirectTo: `${appUrl}/api/auth/confirm?next=${encodeURIComponent(safeNext(next))}` } : undefined;
      const { data, error } = await sb.auth.signUp({ email, password, ...(options ? { options } : {}) });
      if (error) return { ok: false, error: error.message || 'Could not create account.' };
      if (data?.user && !data?.session) return { ok: true, delivery: 'confirm', identifier: email };
      if (!data?.user) return { ok: false, error: 'Could not create account.' };
      return { ok: true, user: { id: data.user.id, email: data.user.email || email } };
    }
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error || !data?.user) return { ok: false, error: error?.message || 'Invalid email or password.' };
    return { ok: true, user: { id: data.user.id, email: data.user.email || email } };
  }

  if (!localLoginAllowed()) {
    return { ok: false, error: 'Sign-in is not configured on this server.' };
  }

  return withService(async (c) => {
    await c.query('create table if not exists app_private.user_credentials (user_id uuid primary key references auth.users(id) on delete cascade, password_hash text not null, updated_at timestamptz not null default now())');
    const existing = await c.query(
      'select u.id, u.email, cred.password_hash from auth.users u left join app_private.user_credentials cred on cred.user_id = u.id where u.email = $1',
      [email]
    );
    const hasCred = Boolean(existing.rowCount && existing.rows[0].password_hash);
    if (mode === 'signup') {
      if (hasCred) return { ok: false, error: 'An account already exists with that email. Sign in instead.' };
    } else if (mode === 'signin') {
      if (!hasCred) return { ok: false, error: 'No account found with that email. Create an account instead.' };
    }
    if (hasCred) {
      const row = existing.rows[0];
      if (!verifyPassword(password, row.password_hash)) return { ok: false, error: 'Incorrect password.' };
      return { ok: true, user: { id: row.id, email: row.email } };
    }
    const u = existing.rowCount
      ? existing.rows[0]
      : (await c.query('insert into auth.users(email) values ($1) returning id, email', [email])).rows[0];
    await c.query(
      'insert into app_private.user_credentials(user_id, password_hash) values ($1, $2) on conflict (user_id) do update set password_hash = excluded.password_hash, updated_at = now()',
      [u.id, hashPassword(password)]
    );
    return { ok: true, user: { id: u.id, email: u.email } };
  });
}

export function parseIdentifier(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (s.includes('@')) {
    const email = s.toLowerCase();
    return EMAIL.test(email) ? { kind: 'email', value: email } : null;
  }
  const phone = s.replace(/[\s\-().]/g, '');
  return PHONE.test(phone) ? { kind: 'phone', value: phone } : null;
}

export async function quickSignIn(identifierRaw, next, appUrl) {
  const id = parseIdentifier(identifierRaw);
  if (!id) return { ok: false, error: 'Enter a valid email address or mobile number.' };
  if (authProvider() === 'supabase') {
    const { createClient } = await import('@supabase/supabase-js');
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    if (id.kind === 'email') {
      const { error } = await sb.auth.signInWithOtp({ email: id.value, options: { emailRedirectTo: `${appUrl}/api/auth/confirm?next=${encodeURIComponent(safeNext(next))}` } });
      if (error) return { ok: false, error: 'We could not send the sign-in email. Try again in a minute.' };
      return { ok: true, delivery: 'email', identifier: id.value };
    }
    const { error } = await sb.auth.signInWithOtp({ phone: id.value });
    if (error) return { ok: false, error: error.message || 'We could not send the SMS code. Check your Supabase phone/SMS settings.' };
    return { ok: true, delivery: 'sms', identifier: id.value };
  }
  if (!localLoginAllowed()) return { ok: false, error: 'Sign-in is not configured on this server.' };
  const user = await withService(async (c) => {
    const u = await c.query('insert into auth.users(email) values ($1) on conflict (email) do update set email = excluded.email returning id, email', [id.value]);
    return u.rows[0];
  });
  return { ok: true, delivery: 'instant', user, next: safeNext(next) };
}

export async function requestMagicLink(emailRaw, next, appUrl) {
  const email = String(emailRaw || '').trim().toLowerCase();
  if (!EMAIL.test(email)) return { ok: false, error: 'Enter a valid email address.' };
  if (authProvider() === 'supabase') {
    const { createClient } = await import('@supabase/supabase-js');
    const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: `${appUrl}/api/auth/confirm?next=${encodeURIComponent(safeNext(next))}` } });
    if (error) return { ok: false, error: 'We could not send the sign-in email. Try again in a minute.' };
    return { ok: true, delivery: 'email' };
  }
  if (!localLoginAllowed()) return { ok: false, error: 'Sign-in is not configured on this server.' };
  const token = crypto.randomBytes(32).toString('base64url');
  await withService((c) => c.query("insert into app_private.login_tokens(token_hash, email, next_path, expires_at) values ($1, $2, $3, now() + interval '15 minutes')", [sha(token), email, safeNext(next)]));
  return { ok: true, delivery: 'dev', devLink: `${appUrl}/api/auth/verify?token=${token}` };
}

/** Consume a local token once → user. */
export async function verifyLocalToken(token) {
  if (authProvider() !== 'local' || !localLoginAllowed()) return null;
  if (!token || authProvider() !== 'local') return null;
  return withService(async (c) => {
    const r = await c.query('update app_private.login_tokens set used_at = now() where token_hash = $1 and used_at is null and expires_at > now() returning email, next_path', [sha(token)]);
    if (!r.rowCount) return null;
    const { email, next_path } = r.rows[0];
    const u = await c.query('insert into auth.users(email) values ($1) on conflict (email) do update set email = excluded.email returning id, email', [email]);
    return { user: u.rows[0], next: next_path };
  });
}

export async function verifySupabaseOtp(tokenHash, type = 'email') {
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type });
  if (error || !data?.user) return null;
  return { id: data.user.id, email: data.user.email || data.user.phone };
}

export async function verifySupabasePhoneOtp(phone, token) {
  const id = parseIdentifier(phone);
  if (!id || id.kind !== 'phone') return null;
  const { createClient } = await import('@supabase/supabase-js');
  const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, { auth: { persistSession: false } });
  const { data, error } = await sb.auth.verifyOtp({ phone: id.value, token: String(token || '').trim(), type: 'sms' });
  if (error || !data?.user) return null;
  return { id: data.user.id, email: data.user.phone || data.user.email || id.value };
}
