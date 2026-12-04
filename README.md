# InstanHire

ATS readability checker and resume tailor for students and freshers. Upload or paste an existing resume to inspect ATS readability, missing keywords, and recommended projects/courses, or paste a job link/description to match requirements against your master profile, review suggested bullets, and export an immutable single-column LaTeX/PDF resume saved alongside the exact job posting.

**Factual rule:** every claim in an exported resume comes from your profile or from answers you confirmed. The model cannot add a technology, number, or level of ownership the evidence lacks; a deterministic guard in `lib/analysis/guard.js` blocks it. A model's "supported" verdict is also capped by a lexicon-based evidence check, so PostgreSQL never counts as supported by MongoDB.

## Quick start (local, demo mode, no paid API calls)

Requirements: Node 22, PostgreSQL 16, `pdflatex` (TeX Live), and `pdftotext`/`pdfinfo` (poppler).

```bash
sudo apt-get install -y texlive-latex-base texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended lmodern poppler-utils
```

```bash
npm install
```

```bash
sudo -u postgres bash scripts/setup-local-db.sh
```

Create `.env.local` with local development values:

```env
APP_URL=http://localhost:3000
AUTH_PROVIDER=local
DATABASE_URL=postgres://roledraft:roledraft@localhost:5432/roledraft
SESSION_SECRET=<generate 32+ random hex chars>
OPENROUTER_API_KEY=
```

Generate a random `SESSION_SECRET`:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run database migrations and start the dev server:

```bash
npm run db:migrate
npm run dev
```

Open http://localhost:3000. Without `OPENROUTER_API_KEY`, the app runs in **demo mode**: requirement extraction and suggestions are rule-based, and a banner says so on every page. With `AUTH_PROVIDER=local`, email/password sign-up and sign-in are stored locally in `app_private.user_credentials` (development/demo only).

To render the Phase 1 fixture straight to PDF, `.tex`, and extracted text:

```bash
npm run render:fixture -- fixtures/profiles/ananya.json out
```

### Docker

Set a random `SESSION_SECRET` of at least 32 characters, then run `docker compose up --build`. The demo app and Postgres ports bind to loopback. Set `ROLEDRAFT_DB_PORT` if host port 5432 is occupied.

## Configuration

| Variable | Purpose |
|---|---|
| `APP_URL` | Public origin (`https://...` required in production; `http://localhost:3000` in demo/dev) |
| `DATABASE_URL` | Local Postgres or Supabase Postgres connection string (requires `?sslmode=verify-full` in production) |
| `SESSION_SECRET` | 32+ random characters; signs the `rd_session` cookie (placeholders rejected at startup) |
| `AUTH_PROVIDER` | `local` (dev/demo only) or `supabase` (required in production) |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Required when `AUTH_PROVIDER=supabase` |
| `TRUSTED_CLIENT_IP_HEADER` | Single-IP header overwritten by your reverse proxy (required in production, e.g. `cf-connecting-ip`, `x-real-ip`) |
| `OPENROUTER_API_KEY` | Enables AI extraction/drafting; empty = rule-based demo mode |
| `OPENROUTER_MODEL_EXTRACT`, `OPENROUTER_MODEL_DRAFT` | Any OpenRouter model supporting `response_format: json_schema` |
| `ALLOW_PUBLIC_AI` | Optional (`1` to allow unauthenticated `/api/jobs/analyze` previews to use OpenRouter in production; defaults to rule-based) |
| `LATEX_SERVICE_URL`, `LATEX_SERVICE_TOKEN` | Optional remote compiler (`npm run latex:service`) when the web host lacks TeX |

## Tests

```bash
npm test
```

Runs the Vitest suite. The full suite requires Postgres (`roledraft_test` database, migrated) plus `pdflatex` and `poppler`. Coverage includes LaTeX escaping and rendering, PDF text reading-order checks, requirement extraction, evidence matching, eligibility rules, the factual guard, draft merging, OpenRouter structured output contract, SSRF and intake parsing, two-user RLS isolation, export versioning, and production startup guards.

```bash
node scripts/migrate.mjs postgres://roledraft:roledraft@localhost:5432/roledraft_test
```

Browser end-to-end tests require a production build and the Phase 1 fixture PDFs:

```bash
npm run build && APP_URL=http://localhost:3000 AUTH_PROVIDER=local ALLOW_DEV_LOGIN=1 npm run start:demo
```

```bash
npm run render:fixture -- fixtures/profiles/ananya.json out && npm run render:fixture -- fixtures/profiles/rohan.json out && npm run test:e2e
```

These use Playwright (`npm i -D playwright` if not installed globally). Screenshots are saved to `out/screens/`.

## Deployment

- **Database and auth:** create a Supabase project and run `npm run db:migrate` against its connection string. The migrations reuse Supabase's `authenticated` role and `auth.uid()`. Set `AUTH_PROVIDER=supabase`, set Supabase **Site URL** to your HTTPS origin, add `<APP_URL>/api/auth/confirm` to **Redirect URLs**, and update both email templates:
  - **Confirm signup:** `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=signup&next=/continue`
  - **Magic Link:** `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/continue`
- **App:** deploy using [`Dockerfile`](Dockerfile) (includes `pdflatex` and `poppler`), or run `next start` on any Node 22 host. On a TeX-less host (e.g. Vercel), deploy [`scripts/latex-service.mjs`](scripts/latex-service.mjs) separately via Docker and set `LATEX_SERVICE_URL` + `LATEX_SERVICE_TOKEN`. Resume PDF import also requires `pdftotext` on the web host (DOCX/TXT/TEX import and pasted text work without it).
- **Startup validation:** `npm start` runs [`scripts/validate-startup.mjs`](scripts/validate-startup.mjs) before starting Next.js. Production requires HTTPS `APP_URL`, `AUTH_PROVIDER=supabase` (with `ALLOW_DEV_LOGIN` unset), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `TRUSTED_CLIENT_IP_HEADER`, `DATABASE_URL` with `sslmode=verify-full` (plus `sslrootcert` if required), and a random 32+ character `SESSION_SECRET`.
- **Health & proxy:** point container/load-balancer health checks to `GET /api/health` (returns HTTP `200` when Postgres responds, `503` otherwise). Restrict direct app access behind your reverse proxy, enforce proxy-level rate limits and body caps, and set CPU/memory limits on app containers.
- **Pre-launch staging checks:** verify Supabase sign-up/email delivery, two-user RLS isolation, PDF/DOCX import, PDF export, live OpenRouter calls, and database backup restore before accepting real user data.

## Architecture

```
app/                      Next.js App Router pages & API routes (/api/health, auth, profile, jobs, applications, versions)
components/               UI shell, ATS checker, resume preview, job summary, auth modal
lib/resume/               Profile + ResumeDoc schemas (stable IDs), selection → ResumeDoc, Word (.doc) export
lib/latex/                Trusted template, escaping, pdflatex runner (no shell escape, timeout, prlimit,
                          temp-dir cleanup), pdftotext, PDF text check
lib/analysis/             Rule extractor (demo), lexicon, evidence matching, eligibility, factual guard,
                          ATS readability scorer, course/project recommender, draft assembly/merge
lib/ai/                   OpenRouter client (timeouts, bounded retries), structured tasks with schema +
                          semantic validation and one repair attempt
lib/intake/               SSRF-safe fetch (every hop resolved and pinned to a public IP), page classifier
                          (JSON-LD vs visible text, careers pages, forms, closed roles, login walls)
lib/importer/             PDF/DOCX/TXT/TEX → plain text → reviewable profile draft (file never stored)
lib/server/               Services, bounded JSON/upload reading, startup config validation; user queries run as
                          Postgres role `authenticated` with RLS + explicit user_id filter
migrations/               001_init.sql (schema, RLS, immutable resume_versions), 002_auth_hardening.sql
```

### Decisions worth knowing

- **One data path:** the server connects to Postgres directly and runs each user query inside `set local role authenticated` with the JWT subject set, enforcing RLS locally identically to Supabase.
- **Sessions & revocation:** sign-in issues an `HS256` signed, `httpOnly` `rd_session` cookie with a unique `jti`. Logging out records the `jti` in `app_private.revoked_tokens` and clears the cookie. Mutating API calls require the `x-requested-with: roledraft` custom header as CSRF protection.
- **Profile & export storage:** profiles are stored as JSONB with monotonically increasing revisions. Applications record the profile revision they were drafted from and flag stale drafts when the profile changes. Exported `resume_versions` store `ResumeDoc`, `.tex`, PDF bytes, and extracted text, and are immutable (no `UPDATE` grant plus a database trigger).
- **Uploaded resumes** are parsed in memory and immediately discarded.
- **Eligibility** (batch year, degree) is computed deterministically, not by the model. A conflict requires an explicit condition plus a confirmed contradicting fact; anything missing is `unknown`.
- **Dates go on the entry's second line,** not right-aligned, keeping `pdftotext` reading order intact.
- **ATS score disclaimer:** the resume checker reports heuristic readability and keyword-match scores based on the uploaded resume and posting; it cannot measure how an employer's specific ATS ranks an application.

## Verification status

- Unit, analysis, intake, AI contract (mocked `fetch`), and production-guard checks pass locally, and `npm run build` compiles cleanly.
- `tests/phase1-render.test.js` (`pdflatex`/`poppler`) and `tests/phase5-data.test.js` (Postgres RLS) require those host services/binaries and must be run in Docker or your Linux/CI environment.
- Live OpenRouter requests, Supabase email delivery, and real third-party job URL scraping should be verified in your target staging deployment before launch.
