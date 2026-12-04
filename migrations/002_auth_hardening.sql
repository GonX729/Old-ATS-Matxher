-- Persist local user credentials in schema migrations and support server-side session revocation.
create table if not exists app_private.user_credentials (
  user_id uuid primary key references auth.users(id) on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists app_private.revoked_tokens (
  jti text primary key,
  expires_at timestamptz not null
);
create index if not exists revoked_tokens_expires_idx on app_private.revoked_tokens(expires_at);
