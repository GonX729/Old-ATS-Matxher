-- RoleDraft schema. Runs on Supabase Postgres or plain Postgres (local dev/tests).
create extension if not exists pgcrypto;

-- ---- Supabase compatibility shims (no-ops on Supabase) ----
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
exception when insufficient_privilege then
  raise exception 'Role "authenticated" is missing. Run scripts/setup-local-db.sh as a superuser first.';
end $$;
do $$ begin
  execute format('grant authenticated to %I', current_user);
exception when others then null; end $$;
do $$ begin
  if not exists (select 1 from pg_namespace where nspname = 'auth') then
    create schema auth;
  end if;
exception when insufficient_privilege then null; end $$;
do $$ begin
  if to_regclass('auth.users') is null then
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, created_at timestamptz not null default now());
  end if;
exception when insufficient_privilege then null; end $$;
do $$ begin
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'auth' and p.proname = 'uid') then
    execute $f$create function auth.uid() returns uuid language sql stable as $b$
      select nullif(coalesce(current_setting('request.jwt.claim.sub', true), (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')), '')::uuid
    $b$ $f$;
  end if;
exception when insufficient_privilege then null; end $$;
do $$ begin
  execute 'grant usage on schema auth to authenticated';
exception when others then null; end $$;
do $$ begin execute 'grant execute on function auth.uid() to authenticated'; exception when others then null; end $$;

-- ---- Private server-only tables ----
create schema if not exists app_private;
revoke all on schema app_private from public;
create table if not exists app_private.login_tokens (
  token_hash text primary key,
  email text not null,
  next_path text not null default '/',
  expires_at timestamptz not null,
  used_at timestamptz
);
create table if not exists app_private.job_analysis_cache (
  cache_key text primary key,
  analysis jsonb not null,
  provider text not null,
  created_at timestamptz not null default now()
);

-- ---- User data (owner-scoped with RLS) ----
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  revision integer not null default 1,
  updated_at timestamptz not null default now()
);

create table if not exists public.profile_revisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  revision integer not null,
  data jsonb not null,
  created_at timestamptz not null default now(),
  unique (user_id, revision)
);

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null check (source_type in ('url', 'text')),
  source_url text,
  final_url text,
  company text not null default '',
  title text not null default '',
  location text not null default '',
  employment_type text not null default '',
  description text not null,            -- snapshot used for tailoring
  content_hash text not null,
  analysis jsonb not null,               -- requirements with stable IDs
  analysis_provider text not null,
  created_at timestamptz not null default now()
);
create index if not exists jobs_user_idx on public.jobs(user_id);

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  profile_revision integer,
  status text not null default 'draft' check (status in ('draft', 'exported')),
  draft jsonb,
  draft_rev integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists applications_user_idx on public.applications(user_id, updated_at desc);

create table if not exists public.resume_versions (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version_no integer not null,
  content_hash text not null,
  resume_doc jsonb not null,
  tex text not null,
  pdf bytea not null,
  pdf_text text not null,
  check_result jsonb not null,
  filename text not null,
  profile_revision integer,
  template_version text not null,
  created_at timestamptz not null default now(),
  unique (application_id, content_hash),
  unique (application_id, version_no)
);

-- Exported versions are immutable.
create or replace function public.forbid_update() returns trigger language plpgsql as $$
begin raise exception 'resume versions are immutable'; end $$;
drop trigger if exists resume_versions_immutable on public.resume_versions;
create trigger resume_versions_immutable before update on public.resume_versions for each row execute function public.forbid_update();

-- ---- Row-level security ----
alter table public.profiles enable row level security;
alter table public.profile_revisions enable row level security;
alter table public.jobs enable row level security;
alter table public.applications enable row level security;
alter table public.resume_versions enable row level security;

do $$
declare t text;
begin
  foreach t in array array['profiles', 'profile_revisions', 'jobs', 'applications'] loop
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
drop policy if exists owner_select on public.resume_versions;
drop policy if exists owner_insert on public.resume_versions;
drop policy if exists owner_delete on public.resume_versions;
create policy owner_select on public.resume_versions for select to authenticated using (user_id = auth.uid());
create policy owner_insert on public.resume_versions for insert to authenticated with check (
  user_id = auth.uid() and exists (select 1 from public.applications a where a.id = application_id and a.user_id = auth.uid()));
create policy owner_delete on public.resume_versions for delete to authenticated using (user_id = auth.uid());

-- Applications may only point at the owner's own job.
drop policy if exists owner_job on public.applications;
create policy owner_job on public.applications as restrictive for all to authenticated
  using (true) with check (exists (select 1 from public.jobs j where j.id = job_id and j.user_id = auth.uid()));

grant usage on schema public to authenticated;
grant select, insert, update, delete on public.profiles, public.profile_revisions, public.jobs, public.applications to authenticated;
grant select, insert, delete on public.resume_versions to authenticated;
