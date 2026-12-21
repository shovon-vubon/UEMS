-- Existing hosted installations can already have this rate limiter.
create table if not exists internal.hosted_login_counts (bucket text primary key, started timestamptz not null, attempts integer not null);
revoke all on internal.hosted_login_counts from public, anon, authenticated;
create or replace function public.allow_hosted_login(login text) returns boolean language plpgsql security definer set search_path=pg_catalog,internal,pg_temp as $$
declare k text; n integer;
begin
 if login is null or login !~ '^[a-z0-9_.-]{3,48}$' then return false; end if;
 foreach k in array array['global','user/'||login] loop
  insert into internal.hosted_login_counts values(k,now(),1)
  on conflict(bucket) do update set started=case when hosted_login_counts.started<=now()-interval '1 minute' then now() else hosted_login_counts.started end,
  attempts=case when hosted_login_counts.started<=now()-interval '1 minute' then 1 else hosted_login_counts.attempts+1 end returning attempts into n;
  if n>(case when k='global' then 120 else 10 end) then return false; end if;
 end loop;
 return true;
end $$;
revoke all on function public.allow_hosted_login(text) from public,anon,authenticated;
grant execute on function public.allow_hosted_login(text) to service_role;
