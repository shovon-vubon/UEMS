create function public.register_profile(person uuid,organization uuid,login_name text,full_name text,account_role text,rights text[],branch_ids uuid[]) returns void language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,org,username,display_name,role,permissions) values(person,organization,login_name,full_name,account_role,rights);
 insert into memberships(org,branch,person) select organization,b,person from unnest(branch_ids) b; end $$;
revoke all on function public.register_profile(uuid,uuid,text,text,text,text[],uuid[]) from public,anon,authenticated;
grant execute on function public.register_profile(uuid,uuid,text,text,text,text[],uuid[]) to service_role;
create function public.manage_profile(person_id uuid,account_role text,is_active boolean,rights text[],branch_ids uuid[]) returns void language plpgsql security definer set search_path=public as $$
declare target profiles;
begin select * into target from profiles where id=person_id for update;
 if not internal.admin(target.org) or target.org is null or person_id=auth.uid() or target.role='super' or account_role not in ('admin','editor','member','viewer')
 then raise exception 'Account change unavailable'; end if;
 update profiles set role=account_role,active=is_active,permissions=rights where id=person_id;
 delete from memberships where person=person_id;
 insert into memberships(org,branch,person) select target.org,b,person_id from unnest(branch_ids)b; end $$;
