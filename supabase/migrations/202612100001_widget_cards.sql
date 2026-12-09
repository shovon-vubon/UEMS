create or replace function public.widget_agenda(device_token text) returns jsonb language plpgsql security definer set search_path=public as $$
declare p profiles;zone text;items jsonb;
begin select u.* into p from profiles u join internal.widget_access a on a.person=u.id join organizations o on o.id=u.org
 where u.active and o.active and a.expires>now() and a.fingerprint=sha256(convert_to(device_token,'UTF8'));
 if p.id is null then raise exception 'Device access expired';end if;select timezone into zone from organizations where id=p.org;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts),'[]'::jsonb) into items from
 (select e.id,e.title,e.starts,e.ends,e.all_day,e.priority,b.color from events e join branches b on b.id=e.branch where e.org=p.org and e.ends>=now()
 and e.starts<now()+interval '7 days' and not e.archived and e.status not in ('Draft','Cancelled') and internal.visible(e,p) order by e.starts limit 4) q;
 return jsonb_build_object('zone',zone,'can_create',p.role <> 'viewer','events',items);end $$;
