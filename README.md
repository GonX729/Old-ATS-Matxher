# InstanHire

ATS readability checker and resume tailor for students and freshers. Upload a resume or paste a job posting to check match gaps, review suggested bullets, and export a tailored LaTeX/PDF resume.

## Requirements

- Node.js 22
- PostgreSQL 16 (or Supabase)
- `pdflatex` (TeX Live) and `pdftotext`/`pdfinfo` (Poppler) — or use Docker

## Quick start (local)

```bash
npm install
sudo -u postgres bash scripts/setup-local-db.sh
```

Create `.env.local`:

```env
APP_URL=http://localhost:3000
AUTH_PROVIDER=local
DATABASE_URL=postgres://roledraft:roledraft@localhost:5432/roledraft
SESSION_SECRET=<32+ random characters>
OPENROUTER_API_KEY=
```

Migrate and run:

```bash
npm run db:migrate
npm run dev
```

Open `http://localhost:3000`. Leave `OPENROUTER_API_KEY` empty to run in rule-based demo mode.

## Docker

```bash
SESSION_SECRET=<32+ random characters> docker compose up --build
```

## Key environment variables

| Variable | Purpose |
|---|---|
| `APP_URL` | App origin (`https://...` required in production) |
| `DATABASE_URL` | Postgres URL (requires `?sslmode=verify-full` in production) |
| `SESSION_SECRET` | Random 32+ character cookie signing secret |
| `AUTH_PROVIDER` | `local` (dev) or `supabase` (production) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Supabase Auth settings |
| `TRUSTED_CLIENT_IP_HEADER` | Proxy client IP header (required in production) |
| `OPENROUTER_API_KEY` | Enables AI extraction & drafting (empty = demo mode) |
| `LATEX_SERVICE_URL`, `LATEX_SERVICE_TOKEN` | Optional remote compiler (`npm run latex:service`) |

## Scripts

- `npm run dev` — start dev server
- `npm run build` — production build
- `npm start` — validate production env & start server
- `npm run db:migrate` — apply SQL migrations
- `npm test` — run Vitest suite

## Production notes

- Run `npm run db:migrate` against your production database.
- In Supabase Auth, set **Site URL** to `APP_URL`, add `<APP_URL>/api/auth/confirm` to **Redirect URLs**, and point **Confirm signup** (`type=signup`) and **Magic Link** (`type=email`) templates to:
  `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/continue`
- Health check endpoint: `GET /api/health`.
