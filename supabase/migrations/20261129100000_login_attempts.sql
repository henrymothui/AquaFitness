-- Failed sign-in attempts, used to slow down password guessing.
-- Rows are written and read only by the server with the service role.

create table if not exists public.login_attempts (
  id bigint generated always as identity primary key,
  identifier text not null check (length(identifier) between 1 and 320),
  attempted_at timestamptz not null default now()
);

create index if not exists login_attempts_identifier_time_idx
  on public.login_attempts (identifier, attempted_at desc);

alter table public.login_attempts enable row level security;
alter table public.login_attempts force row level security;
revoke all on table public.login_attempts from public, anon, authenticated;

comment on table public.login_attempts is
  'Recent failed sign-ins per identifier. Old rows are pruned by the app.';
