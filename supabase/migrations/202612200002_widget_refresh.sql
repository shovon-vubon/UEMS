-- Push only invalidates a paired widget. All calendar reads still use widget_agenda.
create table internal.widget_sender (
 singleton boolean primary key default true check(singleton),
 endpoint text not null check(endpoint like 'https://%.supabase.co/functions/v1/widget-refresh/send')
);
alter table internal.widget_access add column push_address text;
create table internal.widget_wake (
 id uuid primary key default gen_random_uuid(),
 person uuid not null references internal.widget_access(person) on delete cascade,
 transaction_id bigint not null default txid_current(),
 expires timestamptz not null default now()+interval '5 minutes',
 unique(person,transaction_id)
);
create index widget_wake_expiry on internal.widget_wake(expires);
revoke all on internal.widget_sender,internal.widget_wake from public,anon,authenticated;

create function public.widget_register_push(pair_code text,address text) returns boolean
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if length(pair_code) is distinct from 64 or address is null or length(address) not between 32 and 4096
    or address !~ '^[a-zA-Z0-9_:-]+$' then return false; end if;
 update internal.widget_access a set push_address=address
 from profiles p join organizations o on o.id=p.org
 where a.person=p.id and p.active and o.active and a.expires>now()
 and a.fingerprint=sha256(convert_to(pair_code,'UTF8'));
 return found;
end $$;

create function internal.reset_widget_push() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if old.fingerprint is distinct from new.fingerprint then new.push_address=null; end if;
 return new;
end $$;
create trigger widget_repaired before update of fingerprint on internal.widget_access
for each row execute function internal.reset_widget_push();

create function public.widget_claim_wake(ticket uuid) returns text
language sql security definer set search_path=public,pg_temp as $$
 with claimed as (delete from internal.widget_wake where id=ticket returning person,expires)
 select a.push_address from claimed c join internal.widget_access a on a.person=c.person
 join profiles p on p.id=a.person join organizations o on o.id=p.org
 where c.expires>now() and a.expires>now() and p.active and o.active
$$;
revoke all on function public.widget_register_push(text,text), public.widget_claim_wake(uuid) from public,anon,authenticated;
grant execute on function public.widget_register_push(text,text), public.widget_claim_wake(uuid) to service_role;

create function internal.wake_widgets() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare endpoint_url text; ticket uuid;
begin
 select endpoint into endpoint_url from internal.widget_sender;
 if endpoint_url is null then return null; end if;
 delete from internal.widget_wake where expires<now();
 for ticket in
   insert into internal.widget_wake(person)
   select p.id from internal.widget_access a join profiles p on p.id=a.person
   join organizations o on o.id=p.org
   where p.org=coalesce(new.org,old.org) and p.active and o.active and a.expires>now()
   and a.push_address is not null and (
     (tg_op<>'DELETE' and not new.archived and new.status not in ('Draft','Cancelled') and internal.visible(new,p))
     or (tg_op<>'INSERT' and not old.archived and old.status not in ('Draft','Cancelled') and internal.visible(old,p)))
   on conflict do nothing returning id
 loop
   perform net.http_post(url:=endpoint_url,headers:=jsonb_build_object('Content-Type','application/json',
      'Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='uems_anon')),
      body:=jsonb_build_object('ticket',ticket),timeout_milliseconds:=15000);
 end loop;
 return null;
exception when others then
 raise warning 'Widget refresh deferred to periodic sync (%)',sqlstate;
 return null;
end $$;
revoke all on function internal.wake_widgets(),internal.reset_widget_push() from public,anon,authenticated;
create trigger wake_paired_widgets after insert or update or delete on public.events
for each row execute function internal.wake_widgets();
