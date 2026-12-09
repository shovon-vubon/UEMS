create table internal.denied_sessions(id uuid primary key, person uuid not null references profiles(id) on delete cascade, revoked_at timestamptz not null default now());
create or replace function internal.session_verified() returns boolean language sql stable security definer set search_path=public as $$
 select (coalesce(auth.jwt()->>'aal'='aal2',false) or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified'))
 and not exists(select from internal.denied_sessions where id=nullif(auth.jwt()->>'session_id','')::uuid)
$$;
create function public.my_sessions() returns table(id uuid,created timestamptz,current_device boolean) language sql stable security definer set search_path=public as $$
 select s.id,s.created_at,s.id=nullif(auth.jwt()->>'session_id','')::uuid from auth.sessions s where s.user_id=(internal.me()).id
 and not exists(select from internal.denied_sessions r where r.id=s.id) order by s.created_at desc
$$;
create function public.revoke_session(target uuid) returns void language plpgsql security definer set search_path=public as $$
declare owner uuid;
begin select user_id into owner from auth.sessions where id=target;
 if owner is null or owner is distinct from (internal.me()).id then raise exception 'Session unavailable';end if;
 insert into internal.denied_sessions(id,person) values(target,owner) on conflict do nothing;
 delete from auth.sessions where id=target;
 insert into audit_logs(org,actor,action,entity) values((select org from profiles where id=owner),owner,'Session revoked','sessions');
end $$;
create function internal.drop_device_sessions() returns trigger language plpgsql security definer set search_path=public as $$
begin if old.active and not new.active then
 insert into internal.denied_sessions(id,person) select id,new.id from auth.sessions where user_id=new.id on conflict do nothing;
 delete from auth.sessions where user_id=new.id;delete from internal.widget_access where person=new.id;delete from push_devices where person=new.id;
 end if;return new;end $$;
create trigger deactivate_sessions after update of active on profiles for each row execute function internal.drop_device_sessions();
