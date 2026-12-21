-- Render this template only for a new isolated workspace. Enable pg_cron and pg_net first.
-- The Vault entries contain only the raw values, without a Bearer prefix.
begin;
do $$
begin
  if (select count(*) from public.organizations)<>1
    or not exists(select 1 from public.organizations where name='__ORG__')
    then raise exception 'Unexpected organization'; end if;
  if not exists(select 1 from vault.decrypted_secrets where name='uems_anon'
    and length(decrypted_secret)>30)
    or not exists(select 1 from vault.decrypted_secrets where name='uems_worker_token'
    and length(decrypted_secret)>=32) then
    raise exception 'Configure both project Vault entries before scheduling jobs';
  end if;
  if exists(select 1 from cron.job where command ilike '%clean_retained_data%'
    or command ilike '%/functions/v1/worker%') or exists(select 1 from internal.widget_sender)
    then raise exception 'Existing job or sender configuration requires review'; end if;
end $$;
insert into internal.widget_sender(endpoint)
values ('__BACKEND__/functions/v1/widget-refresh/send');
select cron.schedule('uems-worker','* * * * *',$job$
  select net.http_post(
    url:='__BACKEND__/functions/v1/worker',
    headers:=jsonb_build_object(
      'Content-Type','application/json',
      'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='uems_anon'),
      'x-uems-worker','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='uems_worker_token')
    ),body:='{}'::jsonb,timeout_milliseconds:=30000);
$job$);
select cron.schedule('uems-retention','15 20 * * *','select public.clean_retained_data()');
commit;
