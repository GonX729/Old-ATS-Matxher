import { afterEach, describe, expect, it, vi } from 'vitest';
import { safeNext, createSessionToken, readSessionToken, clearSessionCookie } from '../lib/auth/session.js';
import { quickSignIn, verifyLocalToken } from '../lib/auth/magic.js';
import { boundedBody, clientIp, readJson } from '../lib/server/http.js';
import { validateStartupConfig } from '../lib/server/startup.js';

afterEach(() => vi.unstubAllEnvs());

describe('production guards', () => {
  it('rejects development sign-in and token verification on a public origin', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('APP_URL', 'https://example.test');
    vi.stubEnv('AUTH_PROVIDER', 'local');
    vi.stubEnv('ALLOW_DEV_LOGIN', '1');
    await expect(quickSignIn('user@example.test', '/', process.env.APP_URL)).resolves.toMatchObject({ ok: false });
    await expect(verifyLocalToken('unused')).resolves.toBeNull();
  });

  it('accepts internal redirect paths and rejects control characters and backslashes', () => {
    expect(safeNext('/applications?x=1')).toBe('/applications?x=1');
    expect(safeNext('/\\example.test')).toBe('/');
    expect(safeNext('/\texample.test')).toBe('/');
  });

  it('only uses an explicitly trusted header containing a single IP', () => {
    const req = new Request('https://example.test', {
      headers: { 'x-forwarded-for': '203.0.113.10', 'x-proxy-ip': '2001:db8::1' },
    });
    vi.stubEnv('TRUSTED_CLIENT_IP_HEADER', '');
    expect(clientIp(req)).toBe('unknown');
    vi.stubEnv('TRUSTED_CLIENT_IP_HEADER', 'x-proxy-ip');
    expect(clientIp(req)).toBe('2001:db8::1');
  });

  it('checks the actual body even when content-length is missing or inaccurate', async () => {
    const req = new Request('https://example.test', {
      method: 'POST',
      headers: { 'content-length': '1' },
      body: '123456',
    });
    await expect(boundedBody(req, 5)).rejects.toMatchObject({ status: 413 });
  });

  it('readJson enforces maxBytes and rejects malformed JSON', async () => {
    const tooBig = new Request('https://example.test', { method: 'POST', body: '{"a":"123456"}' });
    await expect(readJson(tooBig, 8)).rejects.toMatchObject({ status: 413 });

    const badJson = new Request('https://example.test', { method: 'POST', body: '{not-json' });
    await expect(readJson(badJson, 128)).rejects.toMatchObject({ status: 400 });
  });

  it('preserves multipart uploads below the limit', async () => {
    const form = new FormData();
    form.set('file', new File(['resume contents'], 'resume.txt'));
    const req = new Request('https://example.test', { method: 'POST', body: form });
    const bounded = await boundedBody(req, 1024);
    const parsed = await bounded.formData();
    expect(await parsed.get('file').text()).toBe('resume contents');
  });

  it('issues session tokens with jti and clears session cookies safely', async () => {
    vi.stubEnv('SESSION_SECRET', '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef');
    const tok = await createSessionToken({ id: '00000000-0000-0000-0000-000000000001', email: 'a@example.test' });
    const parsed = await readSessionToken(tok);
    expect(parsed.id).toBe('00000000-0000-0000-0000-000000000001');
    expect(parsed.jti).toBeTruthy();
    expect(clearSessionCookie()).toMatchObject({ name: 'rd_session', value: '', maxAge: 0, httpOnly: true });
  });

  it('validates production startup config and rejects placeholder secrets', () => {
    const valid = {
      APP_URL: 'https://app.example.com',
      AUTH_PROVIDER: 'supabase',
      SUPABASE_URL: 'https://proj.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      TRUSTED_CLIENT_IP_HEADER: 'cf-connecting-ip',
      DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/postgres?sslmode=verify-full',
      SESSION_SECRET: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    };
    expect(() => validateStartupConfig(valid)).not.toThrow();
    expect(() => validateStartupConfig({ ...valid, SESSION_SECRET: 'replace-with-32-plus-random-characters' })).toThrow(/placeholder/i);
    expect(() => validateStartupConfig({ ...valid, SESSION_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' })).toThrow(/placeholder/i);
    expect(() => validateStartupConfig({ ...valid, APP_URL: 'http://localhost:3000' })).toThrow(/HTTPS/i);
    expect(() => validateStartupConfig({ ...valid, DATABASE_URL: 'postgresql://user:pass@db.example.com:5432/postgres' })).toThrow(/verify-full/i);
  });
});
