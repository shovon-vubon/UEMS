alter table internal.widget_access
  add column ticket_hash bytea unique,
  add column ticket_expires timestamptz;

create function public.begin_widget_setup() returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor profiles=internal.me(); ticket uuid=gen_random_uuid();
begin
  if actor.id is null then raise exception 'Sign in required'; end if;
  insert into internal.widget_access(person,fingerprint,expires,ticket_hash,ticket_expires)
  values(actor.id,sha256(convert_to(gen_random_uuid()::text,'UTF8')),now(),
         sha256(convert_to(ticket::text,'UTF8')),now()+interval '2 minutes')
  on conflict(person) do update set ticket_hash=excluded.ticket_hash,ticket_expires=excluded.ticket_expires;
  return ticket;
end $$;

create function public.finish_widget_setup(ticket uuid) returns text
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare token text=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin
  update internal.widget_access a set fingerprint=sha256(convert_to(token,'UTF8')),
         expires=now()+interval '7 days',ticket_hash=null,ticket_expires=null
  from profiles p join organizations o on o.id=p.org
  where a.person=p.id and p.active and o.active and a.ticket_expires>now()
    and a.ticket_hash=sha256(convert_to(ticket::text,'UTF8'));
  if not found then raise exception 'Setup expired'; end if;
  return token;
end $$;
revoke all on function public.begin_widget_setup(), public.finish_widget_setup(uuid) from public,anon,authenticated;
grant execute on function public.begin_widget_setup() to authenticated;
grant execute on function public.finish_widget_setup(uuid) to service_role;

-- Manual pairing also consumes any outstanding setup link.
create or replace function public.pair_widget() returns text
language sql security definer set search_path=pg_catalog,public,pg_temp as $$
  select public.finish_widget_setup(public.begin_widget_setup())
$$;
