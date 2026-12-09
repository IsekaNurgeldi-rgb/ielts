begin;

create table public.profiles (
  id uuid primary key,
  email text,
  target numeric(2,1) not null default 7 check (target between 0 and 9 and mod(target * 2, 1) = 0),
  vocabulary text[] not null default '{}',
  created_at timestamptz not null default now()
);
create table public.exam_attempts (
  id uuid primary key,
  user_id uuid not null,
  exam_id text not null,
  skill text not null check (skill in ('listening','reading','writing','speaking')),
  mode text not null check (mode in ('exam','practice')),
  run_id uuid,
  started_at timestamptz not null,
  deadline timestamptz,
  listening_at timestamptz,
  finished_at timestamptz,
  answers jsonb not null default '{}',
  flags jsonb not null default '[]',
  notes text not null default '',
  highlights jsonb not null default '{}',
  result jsonb,
  revision integer not null default 0 check (revision >= 0),
  expires_at timestamptz generated always as (deadline) stored,
  status text generated always as (case when finished_at is null then 'IN_PROGRESS' else 'COMPLETED' end) stored,
  check (mode = 'practice' or deadline is not null)
);
create index exam_attempts_user_recent on public.exam_attempts (user_id, started_at desc);
create unique index br_attempt_exam_active on public.exam_attempts (user_id) where mode = 'exam' and finished_at is null;
create unique index br_attempt_practice_active on public.exam_attempts (user_id, exam_id, skill) where mode = 'practice' and finished_at is null;
create unique index br_attempt_run_skill on public.exam_attempts (run_id, skill) where run_id is not null;
create table public.access_keys (
  digest text primary key,
  exam_id text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  redeemed_by uuid,
  redeemed_at timestamptz,
  label text not null default ''
);
create table public.entitlements (
  user_id uuid not null,
  exam_id text not null,
  issued_at timestamptz not null default now(),
  active boolean not null default true,
  primary key (user_id, exam_id)
);
create table public.request_limits (
  subject uuid not null,
  scope text not null,
  day date not null,
  count integer not null check (count > 0),
  primary key (subject, scope, day)
);

alter table public.profiles enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.access_keys enable row level security;
alter table public.entitlements enable row level security;
alter table public.request_limits enable row level security;

revoke all on public.profiles, public.exam_attempts, public.access_keys, public.entitlements, public.request_limits from anon, authenticated;
grant select, insert, update, delete on public.profiles, public.exam_attempts, public.access_keys, public.entitlements, public.request_limits to service_role;

create or replace function public.br_quota(uid uuid, feature text, allowance integer)
returns boolean language plpgsql set search_path = '' as $$
begin
  insert into public.request_limits as l (subject, scope, day, count)
    values (uid, feature, (now() at time zone 'UTC')::date, 1)
    on conflict (subject, scope, day) do update set count = l.count + 1 where l.count < allowance;
  return found;
end;
$$;
revoke execute on function public.br_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.br_quota(uuid, text, integer) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bandroom-recordings', 'bandroom-recordings', false, 12000000, array['audio/webm','audio/mp4','audio/ogg','audio/wav','audio/mpeg'])
on conflict (id) do nothing;

commit;
