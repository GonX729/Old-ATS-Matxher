# InstanHire

Tailor a fresher's resume to one specific job. You paste a job link or description and see the employer's requirements, quoted from the posting. Each requirement is matched against your own profile, and you review suggested bullets before anything is used. You then export a single-column PDF and its LaTeX source, saved with the exact job you applied to.

**Factual rule:** every claim in an exported resume comes from your profile or from answers you confirmed. The model cannot add a technology, number or level of ownership the evidence lacks; a deterministic guard in `lib/analysis/guard.js` blocks it. A model's "supported" verdict is also capped by a lexicon-based evidence check, so PostgreSQL never counts as supported by MongoDB.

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

```bash
cp .env.example .env.local
```

Set `SESSION_SECRET` in `.env.local`, then:

```bash
npm run db:migrate
```

```bash
npm run dev
```

Open http://localhost:3000. Without `OPENROUTER_API_KEY`, the app runs in **demo mode**: requirement extraction and suggestions are rule-based, and a banner says so on every page. Sign-in uses local magic links. No email is sent, and the sign-in page shows the link (development only).

To render the Phase 1 fixture straight to PDF, `.tex` and extracted text:

```bash
npm run render:fixture -- fixtures/profiles/ananya.json out
```

### Docker
Set a random `SESSION_SECRET` of at least 32 characters, then run `docker compose up --build`. The demo app and Postgres ports bind to loopback. Set `ROLEDRAFT_DB_PORT` if host port 5432 is occupied. Use synthetic data with demo sign-in.

## Configuration

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Local Postgres or the Supabase Postgres connection string |
| `SESSION_SECRET` | 32+ characters, signs the session cookie |
| `AUTH_PROVIDER` | `local` (dev magic links) or `supabase` |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Needed when `AUTH_PROVIDER=supabase` |
| `OPENROUTER_API_KEY` | Enables AI; empty = demo mode |
| `OPENROUTER_MODEL_EXTRACT`, `OPENROUTER_MODEL_DRAFT` | Any OpenRouter model that supports `response_format: json_schema` |
| `LATEX_SERVICE_URL`, `LATEX_SERVICE_TOKEN` | Compile on a separate host (`npm run latex:service`) |

## Tests

```bash
npm test
```

This runs the automated test suite. They need Postgres (`roledraft_test` database, already migrated) plus pdflatex and poppler. Coverage: LaTeX escaping and rendering, the PDF text check, requirement extraction, evidence matching, eligibility, the factual guard, draft merging, the OpenRouter contract (malformed JSON, unknown IDs, timeout, 429, auth), SSRF and intake fixtures, two-user RLS, and export versioning.

```bash
node scripts/migrate.mjs postgres://roledraft:roledraft@localhost:5432/roledraft_test
```

Browser end-to-end tests need a production build and the Phase 1 fixture PDFs:

```bash
npm run build && APP_URL=http://localhost:3000 AUTH_PROVIDER=local ALLOW_DEV_LOGIN=1 npm run start:demo
```

```bash
npm run render:fixture -- fixtures/profiles/ananya.json out && npm run render:fixture -- fixtures/profiles/rohan.json out && npm run test:e2e
```

These use Playwright. Install it with `npm i -D playwright` if it isn't available globally. Screenshots are saved to `out/screens/`.

## Deployment

- **Database and auth:** create a Supabase project and run `npm run db:migrate` against its connection string. The migration reuses Supabase's `authenticated` role and `auth.uid()`. Set `AUTH_PROVIDER=supabase` and change both the **Magic Link** and **Confirm signup** email templates' links to
  `{{ .SiteURL }}/api/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/continue` (or `type=signup` for Confirm signup).
- **App:** any Node host that can run `next start`. If the host can't install TeX (for example Vercel), deploy the `Dockerfile` image elsewhere, run `node scripts/latex-service.mjs` there, and set `LATEX_SERVICE_URL` and `LATEX_SERVICE_TOKEN`. Resume import also needs `pdftotext` on the web host; on a TeX-less host, DOCX import and pasted text still work. Health probes can hit `GET /api/health` (returns HTTP 200 when Postgres is reachable).
- Set `APP_URL` to the HTTPS site origin and use a random `SESSION_SECRET`. Production startup requires Supabase Auth and a PostgreSQL connection string with `sslmode=verify-full`. Provide the database CA via `sslrootcert` if required. In production, unauthenticated job previews default to rule-based analysis unless `ALLOW_PUBLIC_AI=1` is set.
- Run migrations once as a release step using an appropriately privileged database connection. The production app container starts only the web server.
- Set `TRUSTED_CLIENT_IP_HEADER` to a single-IP header your reverse proxy overwrites. Restrict direct access to the app. Apply request-body limits and shared rate limits at the proxy, and set CPU and memory limits on app containers. App rate limiting and duplicate-click protection are per process.
- PDF export uses local LaTeX or an explicitly configured HTTPS compiler with a bearer token. Verify PDF import separately on the web host, where it needs poppler.
- Before accepting real résumés, use staging to verify sign-in delivery, two-user isolation, document import, PDF export, live integrations you enable, and restore from a database backup.

## Architecture

```
app/                      Next.js App Router: 4 destinations (New job, Profile, Applications → workspace)
lib/resume/               Profile + ResumeDoc schemas (stable IDs), selection → ResumeDoc
lib/latex/                Trusted template, escaping, pdflatex runner (no shell escape, timeout, prlimit,
                          temp-dir cleanup), pdftotext, PDF text check
lib/analysis/             Rule extractor (demo), lexicon, evidence matching, eligibility, factual guard,
                          draft assembly/merge (locked + edited bullets survive regeneration)
lib/ai/                   OpenRouter client (timeouts, bounded retries), structured tasks with schema +
                          semantic validation and one repair attempt
lib/intake/               SSRF-safe fetch (every hop resolved and pinned to a public IP), page classifier
                          (JSON-LD vs visible text, careers pages, forms, closed roles, login walls)
lib/importer/             PDF/DOCX → text → reviewable profile draft (file never stored)
lib/server/               Services; every query runs as role `authenticated` with RLS + explicit user_id filter
migrations/001_init.sql   Schema, RLS policies, immutable resume_versions
```

### Decisions worth knowing
- **One data path:** the server connects to Postgres directly and runs each user query as `set local role authenticated` with the JWT subject set. RLS is therefore enforced locally exactly as on Supabase, and the tests check it with raw SQL.
- **Sessions:** both sign-in methods end in the same signed, httpOnly app cookie. Mutating API calls must send the `x-requested-with: roledraft` header as CSRF protection.
- **Profile storage:** JSONB with a revision per save, and every revision kept. Applications record the revision they were drafted from; a draft is flagged stale when the profile moves on. Exported versions store the ResumeDoc, `.tex`, PDF bytes and extracted text, and are immutable: the database has no UPDATE grant and a trigger also blocks updates.
- **Uploaded resumes** are parsed in memory and discarded.
- **Eligibility** (batch year, degree) is computed deterministically, not by the model. A conflict needs an explicit condition plus a confirmed contradicting fact; anything missing is "unknown".
- **Dates go on the entry's second line,** not right-aligned. pdftotext moved right-floated or wrapped dates out of reading order, and the PDF text check caught it.
- The resume checker reports heuristic readability and job-match scores based on the uploaded resume and posting. It cannot measure how an employer’s ATS will rank an application.

## Verification status
The Docker production build, automated suite, and Chromium desktop and mobile workflows passed locally. These checks used synthetic data and demo authentication. Verify the following in the target staging deployment before launch:
- OpenRouter: the contract is tested with a fixture client and a mocked `fetch`, but no live request has been made.
- Supabase Auth email delivery.
- Fetching real third-party job URLs: intake is tested against fixture pages through an injected transport.
- Production ingress limits, database certificate configuration, and backup recovery.
