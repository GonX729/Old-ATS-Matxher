export function validateStartupConfig(env, { demo = false } = {}) {
  const required = (name) => {
    const value = env[name]?.trim();
    if (!value) throw new Error(`${name} is required`);
    return value;
  };
  const httpsUrl = (name) => {
    const url = new URL(required(name));
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error(`${name} must use HTTPS`);
    }
  };

  const app = new URL(required('APP_URL'));
  if (app.pathname !== '/' || app.search || app.hash) {
    throw new Error('APP_URL must be an origin');
  }

  if (demo) {
    if (
      app.protocol !== 'http:' ||
      !['localhost', '127.0.0.1', '[::1]'].includes(app.hostname) ||
      env.AUTH_PROVIDER !== 'local' ||
      env.ALLOW_DEV_LOGIN !== '1'
    ) {
      throw new Error('Demo startup requires loopback APP_URL and explicit local authentication');
    }
  } else {
    httpsUrl('APP_URL');
    if (env.AUTH_PROVIDER !== 'supabase' || env.ALLOW_DEV_LOGIN === '1') {
      throw new Error('Production requires Supabase Auth with development login disabled');
    }
    httpsUrl('SUPABASE_URL');
    required('SUPABASE_ANON_KEY');
    const ipHeader = required('TRUSTED_CLIENT_IP_HEADER');
    if (!/^[a-z0-9-]+$/i.test(ipHeader)) {
      throw new Error('TRUSTED_CLIENT_IP_HEADER must be a header name');
    }
    const db = new URL(required('DATABASE_URL'));
    if (db.searchParams.get('sslmode') !== 'verify-full') {
      throw new Error('Production DATABASE_URL requires sslmode=verify-full');
    }
    if (env.LATEX_SERVICE_URL) {
      httpsUrl('LATEX_SERVICE_URL');
      required('LATEX_SERVICE_TOKEN');
    }
  }

  const secret = required('SESSION_SECRET');
  if (
    secret.length < 32 ||
    /^(change-me|replace-with|your-|example|secret)/i.test(secret) ||
    new Set(secret).size < 10
  ) {
    throw new Error('SESSION_SECRET must be a random secret of at least 32 characters and cannot use a placeholder');
  }
}
