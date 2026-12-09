alter table branches add column manager uuid,add constraint branch_manager_org foreign key(org,manager) references profiles(org,id);
grant update(manager) on branches to authenticated;
create function public.edit_member(person_id uuid,full_name text,account_role text,is_active boolean,rights text[],branch_ids uuid[]) returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); target profiles;
begin select * into target from profiles where id=person_id for update;
 if p.id is null or target.id is null or p.org<>target.org or p.id=target.id or target.role='super' or account_role not in ('admin','editor','member','viewer') then raise exception 'Account unavailable';end if;
 if not internal.admin(p.org) and (not ('user.manage'=any(p.permissions)) or target.role not in ('member','viewer') or account_role not in ('member','viewer') or cardinality(rights)>0 or cardinality(target.permissions)>0)
 then raise exception 'Account management permission required';end if;
 if length(trim(full_name)) not between 1 and 160 then raise exception 'Invalid display name';end if;
 update profiles set role=account_role,active=is_active,permissions=rights,display_name=trim(full_name) where id=person_id;
 delete from memberships where person=person_id;insert into memberships(org,branch,person) select target.org,b,person_id from unnest(branch_ids)b;
end $$;
create function public.reset_account_sessions(target uuid) returns void language plpgsql security definer set search_path=public as $$
begin insert into internal.denied_sessions(id,person) select id,target from auth.sessions where user_id=target on conflict do nothing;
 delete from auth.sessions where user_id=target;delete from internal.widget_access where person=target;end $$;
revoke all on function public.reset_account_sessions(uuid) from public,anon,authenticated;
grant execute on function public.reset_account_sessions(uuid) to service_role;
