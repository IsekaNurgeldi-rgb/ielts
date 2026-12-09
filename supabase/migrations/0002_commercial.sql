begin;

create table public.clients (
 id uuid primary key default gen_random_uuid(), name text not null default '', contact text not null default '',
 blocked_at timestamptz, created_at timestamptz not null default now()
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), client_id uuid not null references public.clients(id),
 amount_minor bigint not null check (amount_minor > 0), currency text not null check (currency ~ '^[A-Z]{3}$'),
 memo text not null default '', paid_at timestamptz not null, recorded_by uuid not null, created_at timestamptz not null default now()
);
create index payments_client on public.payments(client_id,paid_at desc);

alter table public.access_keys add column commercial jsonb;
alter table public.entitlements add column access_key text references public.access_keys(digest);
alter table public.entitlements add column scopes jsonb;
alter table public.entitlements add column expires_at timestamptz;
create table public.browser_sessions (
 digest text primary key check (digest ~ '^[0-9a-f]{64}$'),
 client_id uuid not null references public.clients(id), key_digest text references public.access_keys(digest),
 created_at timestamptz not null default now(), expires_at timestamptz not null, revoked_at timestamptz
);
create unique index one_active_session_per_key on public.browser_sessions(key_digest) where revoked_at is null and key_digest is not null;
create index browser_client on public.browser_sessions(client_id);
create table public.admin_audit_logs (
 id uuid primary key default gen_random_uuid(), actor uuid not null, action text not null, subject text not null, created_at timestamptz not null default now()
);
create table public.ai_conversations (
 id uuid primary key, user_id uuid not null, messages jsonb not null default '[]', updated_at timestamptz not null default now()
);
create index conversations_owner on public.ai_conversations (user_id,updated_at desc);

create table public.exams (
 id uuid primary key default gen_random_uuid(), slug text unique not null check (slug ~ '^[a-z0-9][a-z0-9-]{2,59}$'),
 title text not null, manifest jsonb not null, published boolean not null default false, created_at timestamptz not null default now()
);
create table public.exam_sources (
 exam_id uuid primary key references public.exams(id) on delete cascade,
 publisher text not null, collection text, publication_year integer, test_number text, source_url text, license text not null, note text not null
);
create table public.scoring_profiles (
 exam_id uuid primary key references public.exams(id) on delete cascade,
 listening integer[] not null, reading integer[] not null, description text not null
);
create table public.exam_sections (
 id uuid primary key default gen_random_uuid(), exam_id uuid not null references public.exams(id) on delete cascade,
 skill text not null check (skill in ('listening','reading','writing','speaking')), section_content jsonb not null, unique (exam_id,skill)
);
create table public.passages (
 id uuid primary key default gen_random_uuid(), section_id uuid not null references public.exam_sections(id) on delete cascade,
 position integer not null check (position > 0), title text not null, text_body text, transcript jsonb, audio_object text,
 unique(section_id,position)
);
create table public.questions (
 id uuid primary key default gen_random_uuid(), passage_id uuid not null references public.passages(id) on delete cascade,
 position integer not null check (position > 0), kind text not null, prompt text not null, settings jsonb not null, unique (passage_id,position)
);
create table public.question_options (
 id uuid primary key default gen_random_uuid(), question_id uuid not null references public.questions(id) on delete cascade,
 value text not null, label text not null, unique (question_id,value)
);
create table public.private_answer_keys (
 question_id uuid primary key references public.questions(id) on delete cascade, accepted jsonb not null,
 explanation text not null, translations jsonb
);

create table public.exam_answers (
 attempt_id uuid not null references public.exam_attempts(id) on delete cascade, position integer not null check (position between 1 and 40),
 answer jsonb not null, updated_at timestamptz not null default now(), primary key(attempt_id,position)
);
create table public.exam_results (
 attempt_id uuid primary key references public.exam_attempts(id) on delete cascade, raw integer, total integer,
 estimated_band numeric(2,1), report jsonb not null, completed_at timestamptz not null
);
create table public.writing_submissions (
 attempt_id uuid not null references public.exam_attempts(id) on delete cascade, task integer not null check (task in (1,2)),
 response text not null, updated_at timestamptz not null default now(), primary key(attempt_id,task)
);
create table public.speaking_submissions (
 attempt_id uuid not null references public.exam_attempts(id) on delete cascade, part integer not null check (part between 1 and 3),
 object_path text not null, transcript text, recorded_at timestamptz not null default now(), primary key(attempt_id,part)
);
create table public.ai_assessments (
 attempt_id uuid primary key references public.exam_attempts(id) on delete cascade,
 model text not null, methodology text not null, rubric_result jsonb not null, created_at timestamptz not null default now()
);
create table public.platform_settings (
 id text primary key check(id='global'), contact text not null default '', languages text[] not null,
 ai_daily_limit integer not null check(ai_daily_limit between 1 and 1000)
);
create table public.ai_usage_events (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null, feature text not null, model text,
 status text not null, input_tokens integer, output_tokens integer, created_at timestamptz not null default now()
);

do $$
declare tbl text;
begin
 foreach tbl in array array['clients','payments','browser_sessions','admin_audit_logs','ai_conversations','exams','exam_sources','scoring_profiles','exam_sections','passages','questions','question_options','private_answer_keys','exam_answers','exam_results','writing_submissions','speaking_submissions','ai_assessments','ai_usage_events','platform_settings']
 loop
  execute format('alter table public.%I enable row level security', tbl);
  execute format('revoke all on public.%I from public, anon, authenticated', tbl);
  execute format('grant select,insert,update,delete on public.%I to service_role', tbl);
 end loop;
end;
$$;
revoke all on public.profiles, public.exam_attempts, public.access_keys, public.entitlements, public.request_limits from public, anon, authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('bandroom-materials','bandroom-materials',false,50000000,array['audio/mpeg','image/png','image/webp','image/jpeg'])
on conflict(id) do nothing;

create function public.br_claim(code_digest text, token_digest text, token_expiry timestamptz, existing_token text)
returns jsonb language plpgsql set search_path = '' as $$
declare k public.access_keys%rowtype;
declare person public.clients%rowtype;
declare scope jsonb;
begin
 select * into k from public.access_keys where digest=code_digest for update;
 if not found or k.commercial is null or k.revoked_at is not null or k.expires_at<=now() then return '{"status":"invalid"}'; end if;
 select * into person from public.clients where id=(k.commercial->>'client_id')::uuid for share;
 if not found or person.blocked_at is not null then return '{"status":"invalid"}'; end if;
 if k.redeemed_at is not null then
  if exists(select 1 from public.browser_sessions where digest=existing_token and key_digest=k.digest and revoked_at is null and expires_at>now()) then
   return jsonb_build_object('status','existing','scopes',k.commercial->'scopes');
  end if;
  return '{"status":"used"}';
 end if;
 insert into public.browser_sessions(digest,client_id,key_digest,expires_at) values(token_digest,person.id,k.digest,token_expiry);
 update public.access_keys set redeemed_at=now(),redeemed_by=person.id,
  commercial=jsonb_set(commercial,'{activated_at}',to_jsonb(now())) where digest=code_digest;
 for scope in select value from jsonb_array_elements(k.commercial->'scopes') loop
  insert into public.entitlements (user_id,exam_id,access_key,scopes,expires_at)
  values (person.id,scope->>'examId',k.digest,k.commercial->'scopes',k.expires_at)
  on conflict(user_id,exam_id) do update set active=true,access_key=k.digest,scopes=k.commercial->'scopes',expires_at=k.expires_at,issued_at=now();
 end loop;
 return jsonb_build_object('status','active','scopes',k.commercial->'scopes');
end;
$$;

create function public.br_reset_key(key_id text) returns void language plpgsql set search_path = '' as $$
begin
 perform 1 from public.access_keys where digest=key_id for update;
 update public.browser_sessions set revoked_at=now() where key_digest=key_id and revoked_at is null;
 update public.entitlements set active=false where access_key=key_id;
 update public.access_keys set redeemed_at=null,redeemed_by=null,revoked_at=null,
 commercial=jsonb_set(commercial,'{activated_at}','null'::jsonb) where digest=key_id;
end;
$$;

create function public.br_insert_attempt(token text, payload jsonb, consume boolean)
returns boolean language plpgsql set search_path = '' as $$
declare s public.browser_sessions%rowtype;
declare k public.access_keys%rowtype;
declare a public.exam_attempts;
declare available integer;
begin
 a := jsonb_populate_record(null::public.exam_attempts,payload);
 select * into s from public.browser_sessions where digest=token;
 if not found or s.key_digest is null then return false; end if;
 select * into k from public.access_keys where digest=s.key_digest for update;
 if not found or k.revoked_at is not null or k.expires_at<=now() then return false; end if;
 select * into s from public.browser_sessions where digest=token for share;
 if s.revoked_at is not null or s.expires_at<=now() or a.user_id<>s.client_id then return false; end if;
 if not exists(select 1 from public.clients where id=s.client_id and blocked_at is null for share) then return false; end if;
 if not exists (
  select 1 from jsonb_array_elements(k.commercial->'scopes') as scopes(value)
  where value->>'examId'=a.exam_id and ((value->>'skill') is null or (a.run_id is null and value->>'skill'=a.skill))
 ) then return false; end if;
 available:=(k.commercial->>'remaining')::integer;
 if consume and available=0 then return false; end if;
 insert into public.exam_attempts(id,user_id,exam_id,skill,mode,run_id,started_at,deadline,listening_at,finished_at,answers,flags,notes,highlights,result,revision)
 values(a.id,a.user_id,a.exam_id,a.skill,a.mode,a.run_id,a.started_at,a.deadline,a.listening_at,a.finished_at,a.answers,a.flags,a.notes,a.highlights,a.result,a.revision);
 if consume then
  update public.access_keys set commercial=jsonb_set(jsonb_set(commercial,'{used}',to_jsonb((commercial->>'used')::integer+1)),
   '{remaining}',coalesce(to_jsonb(available-1),'null'::jsonb)) where digest=k.digest;
 end if;
 return true;
end;
$$;

create function public.br_import_exam(bundle jsonb, visible boolean) returns uuid
language plpgsql set search_path = '' as $$
declare eid uuid;
declare sid uuid;
declare pid uuid;
declare qid uuid;
declare skill text;
declare entry record;
declare q jsonb;
declare opt jsonb;
declare src jsonb := bundle->'source';
begin
 insert into public.exams (slug,title,manifest,published) values (bundle->>'slug',bundle->>'title',bundle,visible) returning id into eid;
 insert into public.exam_sources values (eid,src->>'publisher',src->>'collection',(src->>'year')::integer,src->>'testNumber',src->>'url',src->>'license',src->>'note');
 insert into public.scoring_profiles values(eid,
  array(select v::integer from jsonb_array_elements_text(bundle->'scoring'->'listening') as items(v)),
  array(select v::integer from jsonb_array_elements_text(bundle->'scoring'->'reading') as items(v)),bundle->'scoring'->>'description');
 foreach skill in array array['reading','listening','writing','speaking'] loop
  insert into public.exam_sections (exam_id,skill,section_content)
  values (eid,skill,case when skill in ('reading','listening') then '[]'::jsonb else bundle->'paper'->skill end) returning id into sid;
  if skill in ('reading','listening') then
   for entry in select value as content, ordinality::integer as ordinal from jsonb_array_elements(bundle->'paper'->skill) with ordinality loop
    insert into public.passages (section_id,position,title,text_body,transcript,audio_object)
    values (sid,entry.ordinal,entry.content->>'title',entry.content->>'text',entry.content->'transcript',
      case when skill='listening' then bundle->'listeningAudio'->(entry.ordinal-1)->>'path' else null end) returning id into pid;
    for q in select value from jsonb_array_elements(entry.content->'questions') loop
     insert into public.questions (passage_id,position,kind,prompt,settings)
     values(pid,(q->>'id')::integer,q->>'type',q->>'prompt',q-'correct'-'explanation'-'explanations'-'options') returning id into qid;
     insert into public.private_answer_keys values(qid,q->'correct',q->>'explanation',q->'explanations');
     for opt in select value from jsonb_array_elements(coalesce(q->'options','[]')) loop
      insert into public.question_options (question_id,value,label) values(qid,opt->>'value',opt->>'label');
     end loop;
    end loop;
   end loop;
  end if;
 end loop;
 return eid;
end;
$$;

create function public.br_replace_draft(bundle jsonb, visible boolean) returns uuid
language plpgsql set search_path = '' as $$
declare active public.exams%rowtype;
begin
 select * into active from public.exams where slug=bundle->>'slug' for update;
 if not found or active.published or exists(select 1 from public.exam_attempts where exam_id=active.slug) then
  raise exception 'Draft is locked' using errcode = '55000';
 end if;
 delete from public.exams where id=active.id;
 return public.br_import_exam(bundle,visible);
end;
$$;

create function public.br_attempt_projection() returns trigger language plpgsql set search_path='' as $$
begin
 if new.answers is distinct from old.answers then
  insert into public.exam_answers(attempt_id,position,answer)
    select new.id,key::integer,value from jsonb_each(new.answers)
    on conflict(attempt_id,position) do update set answer=excluded.answer,updated_at=now();
  if new.skill='writing' then
   insert into public.writing_submissions(attempt_id,task,response)
    select new.id,key::integer,value from jsonb_each_text(new.answers) where key in ('1','2')
    on conflict(attempt_id,task) do update set response=excluded.response,updated_at=now();
  end if;
 end if;
 if new.result is not null and new.result is distinct from old.result then
  insert into public.exam_results values(new.id,(new.result->>'raw')::integer,(new.result->>'total')::integer,(new.result->>'band')::numeric,new.result,new.finished_at)
  on conflict(attempt_id) do update set raw=excluded.raw,total=excluded.total,estimated_band=excluded.estimated_band,report=excluded.report;
  if new.result ? 'estimates' then
   insert into public.ai_assessments(attempt_id,model,methodology,rubric_result)
     values(new.id,coalesce(new.result->>'model','configured'),coalesce(new.result->>'method','bandroom-v1'),new.result->'estimates')
     on conflict(attempt_id) do update set model=excluded.model,methodology=excluded.methodology,rubric_result=excluded.rubric_result;
  end if;
 end if;
 return new;
end;
$$;
create trigger br_attempt_project after update on public.exam_attempts for each row execute function public.br_attempt_projection();
create function public.br_erase_client(uid uuid) returns void language plpgsql set search_path='' as $$
begin
 delete from public.ai_conversations where user_id=uid;
 delete from public.ai_usage_events where owner_id=uid;
 delete from public.exam_attempts where user_id=uid;
 delete from public.entitlements where user_id=uid;
 delete from public.profiles where id=uid;
end;
$$;
revoke execute on function public.br_claim(text,text,timestamptz,text),public.br_reset_key(text),public.br_insert_attempt(text,jsonb,boolean),public.br_import_exam(jsonb,boolean),public.br_replace_draft(jsonb,boolean),public.br_attempt_projection(),public.br_erase_client(uuid) from public,anon,authenticated;
grant execute on function public.br_claim(text,text,timestamptz,text),public.br_reset_key(text),public.br_insert_attempt(text,jsonb,boolean),public.br_import_exam(jsonb,boolean),public.br_replace_draft(jsonb,boolean),public.br_erase_client(uuid) to service_role;
commit;
