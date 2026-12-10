create function internal.capability_for(subject profiles,cap text,scope_branch uuid) returns boolean
language sql stable security definer set search_path=public as $$
 select exists(select from organization_memberships m join organizations o on o.id=m.org
 where m.person=subject.id and m.org=subject.org and subject.active and m.active and o.active
 and (scope_branch is null or exists(select from branches b where b.id=scope_branch and b.org=m.org and b.active))
 and (exists(select from app_role_permissions rp where rp.role_code=m.base_role and rp.permission=cap
 and (m.base_role<>'editor' or exists(select from memberships bm where bm.person=m.person and bm.branch=scope_branch)))
 or (exists(select from membership_permissions mp where mp.org=m.org and mp.person=m.person and mp.permission=cap)
 and (scope_branch is null or exists(select from memberships bm where bm.person=m.person and bm.branch=scope_branch)))
 or internal.assigned_right(subject,cap,scope_branch)))
$$;
create or replace function internal.right_at(right_name text,o uuid,b uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p where p.org=o and internal.capability_for(p,right_name,b))
$$;
create or replace function internal.legacy_right_at(right_name text,o uuid,b uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select internal.right_at(right_name,o,b)
$$;
create function public.review_permissions(person_id uuid,scope_branch uuid) returns table(code text,allowed boolean)
language plpgsql stable security definer set search_path=public as $$
declare actor profiles=internal.me();subject profiles;
begin
 if not internal.admin(actor.org) then raise exception 'Administrator required';end if;
 select * into subject from profiles where id=person_id and org=actor.org;
 if subject.id is null or (scope_branch is not null and not exists(select from branches where org=actor.org and id=scope_branch))
 then raise exception 'Account or branch unavailable';end if;
 return query select c.code,internal.capability_for(subject,c.code,scope_branch) from app_permissions c
 where (scope_branch is not null)=(c.code like 'event.%' or c.code like 'task.%') order by c.code;
end $$;
revoke all on function public.review_permissions(uuid,uuid) from public,anon;
grant execute on function public.review_permissions(uuid,uuid) to authenticated;
