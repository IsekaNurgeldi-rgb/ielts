-- BANDROOM 5.0: public applications (state machine), Telegram admin bot, transactional outbox,
-- access recovery requests and security events. Service-role only: never exposed to anon/authenticated.
create table if not exists public.applications (
  id uuid primary key, name text not null, contact text not null, target numeric(2,1), comment text not null default '',
  plan_id text not null, price_minor bigint not null check (price_minor >= 0), currency text not null,
  days integer not null check (days > 0), remaining integer, subscription boolean not null default false,
  status text not null check (status in ('PENDING','AWAITING_PAYMENT','PAID','APPROVED','ACTIVATION_PENDING','ACTIVE','REJECTED','CANCELLED','EXPIRED','REFUNDED')),
  version integer not null default 0, free_grant boolean not null default false,
  client_id uuid references public.clients(id), payment_id uuid references public.payments(id), key_digest text,
  approved_by text, approved_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists applications_status on public.applications(status, created_at desc);

create table if not exists public.tg_outbox (
  id uuid primary key, dedup text not null unique, chat_id text not null, payload jsonb not null,
  status text not null check (status in ('PENDING','SENT','FAILED')), attempts integer not null default 0,
  next_at timestamptz not null default now(), last_error text, created_at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists tg_outbox_due on public.tg_outbox(status, next_at);
create table if not exists public.tg_updates (id text primary key, created_at timestamptz not null default now());
create table if not exists public.tg_ops (
  id text primary key, admin_id text not null, action text not null, args jsonb not null default '[]',
  expires_at timestamptz not null, used_at timestamptz, created_at timestamptz not null default now()
);
create table if not exists public.tg_admin_state (id text primary key, awaiting text, updated_at timestamptz not null default now());
create table if not exists public.recovery_requests (
  id uuid primary key, client_id uuid not null references public.clients(id), reason text not null default '',
  status text not null check (status in ('PENDING','APPROVED','REJECTED')), decided_by text,
  created_at timestamptz not null default now(), decided_at timestamptz
);
create unique index if not exists one_pending_recovery on public.recovery_requests(client_id) where status = 'PENDING';
create table if not exists public.security_events (
  id uuid primary key, client_id uuid, type text not null, detail jsonb not null default '{}',
  severity text not null check (severity in ('INFO','WARN','CRITICAL')), resolved boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists security_events_open on public.security_events(resolved, created_at desc);

do $$ declare tbl text; begin
  foreach tbl in array array['applications','tg_outbox','tg_updates','tg_ops','tg_admin_state','recovery_requests','security_events'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select,insert,update,delete on public.%I to service_role', tbl);
  end loop;
end $$;
