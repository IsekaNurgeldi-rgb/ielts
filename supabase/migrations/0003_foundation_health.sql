begin;
create function public.br_foundation_health()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'revision', 3,
    'schema', not exists (
      select 1 from unnest(array[
        'profiles','clients','exams','private_answer_keys','access_keys','browser_sessions',
        'entitlements','exam_attempts','exam_results','platform_settings'
      ]) as required(name)
      where to_regclass('public.' || required.name) is null
    ),
    'activation', to_regprocedure('public.br_claim(text,text,timestamp with time zone,text)') is not null,
    'private_buckets', (
      select count(*) = 2 from storage.buckets
      where id in ('bandroom-materials', 'bandroom-recordings') and public is false
    )
  );
$$;
revoke all on function public.br_foundation_health() from public, anon, authenticated;
grant execute on function public.br_foundation_health() to service_role;
commit;
