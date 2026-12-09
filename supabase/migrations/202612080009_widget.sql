create table internal.widget_access (
 person uuid primary key references profiles(id) on delete cascade, fingerprint bytea not null unique, expires timestamptz not null
);
create function public.pair_widget() returns text language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me();token text=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
begin if p.id is null then raise exception 'Sign in required';end if;
 insert into internal.widget_access values(p.id,sha256(convert_to(token,'UTF8')),now()+interval '7 days')
 on conflict(person) do update set fingerprint=excluded.fingerprint,expires=excluded.expires;return token;end $$;
create function public.revoke_widget() returns void language sql security definer set search_path=public as $$
 delete from internal.widget_access where person=(internal.me()).id
$$;
create function public.widget_agenda(device_token text) returns jsonb language plpgsql security definer set search_path=public as $$
declare p profiles;zone text;items jsonb;
begin select u.* into p from profiles u join internal.widget_access a on a.person=u.id join organizations o on o.id=u.org
 where u.active and o.active and a.expires>now() and a.fingerprint=sha256(convert_to(device_token,'UTF8'));
 if p.id is null then raise exception 'Device access expired';end if;select timezone into zone from organizations where id=p.org;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts),'[]'::jsonb) into items from
 (select e.id,e.title,e.starts,e.priority,b.color from events e join branches b on b.id=e.branch where e.org=p.org and e.ends>=now()
 and e.starts<now()+interval '7 days' and not e.archived and e.status not in ('Draft','Cancelled') and internal.visible(e,p) order by e.starts limit 4) q;
 return jsonb_build_object('zone',zone,'events',items);end $$;
revoke all on function public.widget_agenda(text) from public,authenticated,anon;
grant execute on function public.widget_agenda(text) to service_role;
