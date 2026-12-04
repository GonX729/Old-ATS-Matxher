import { route, json, rateLimit, clientIp, readJson } from '@/lib/server/http';
import { requestMagicLink } from '@/lib/auth/magic';

export const runtime = 'nodejs';

export const POST = route(async ({ req }) => {
  rateLimit(`login:${clientIp(req)}`, 10, 10 * 60 * 1000);
  const body = await readJson(req, 16 * 1024).catch((err) => {
    if (err?.status === 413 || err?.status === 408) throw err;
    return {};
  });
  const email = String(body.email || '').trim().toLowerCase();
  if (email) rateLimit(`login-id:${email}`, 5, 10 * 60 * 1000);
  const appUrl = process.env.APP_URL || new URL(req.url).origin;
  const r = await requestMagicLink(body.email, body.next, appUrl);
  return json(r, r.ok ? 200 : 400);
}, { auth: false });
