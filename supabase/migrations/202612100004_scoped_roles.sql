create table app_permissions (code text primary key);
create table app_roles (code text primary key, label text not null, branch_required boolean not null);
create table app_role_permissions (
 role_code text references app_roles, permission text references app_permissions, primary key(role_code,permission)
);
insert into app_permissions select unnest(array['event.create','event.update','event.publish','event.cancel','event.delete','event.mark_important','task.create','task.assign','task.update','branch.manage','user.manage','audit.view','report.view','report.export','records.write','records.review','roles.assign']);
insert into app_roles values ('branch_staff','Branch staff',true),('record_author','Records author',false),('reviewer','Records reviewer',false),('auditor','Organization auditor',false);
insert into app_role_permissions values ('branch_staff','event.create'),('branch_staff','event.update'),('branch_staff','task.create'),('branch_staff','task.assign'),('branch_staff','task.update'),('record_author','records.write'),('reviewer','records.review'),('auditor','audit.view');

create table role_assignments (
 id uuid primary key default gen_random_uuid(), org uuid not null references organizations, person uuid not null, branch uuid,
 role_code text not null references app_roles, valid_from timestamptz not null default now(), valid_until timestamptz,
 revoked_at timestamptz, assigned_by uuid not null, created_at timestamptz not null default now(),
 check(valid_until is null or valid_until>valid_from),
 foreign key(org,person) references profiles(org,id), foreign key(org,branch) references branches(org,id),
 foreign key(org,assigned_by) references profiles(org,id)
);
create index assignment_subject on role_assignments(org,person,role_code) where revoked_at is null;
alter table profiles add column designation text check(length(designation)<=120);
create table branch_membership_history (
 id bigint generated always as identity primary key, org uuid not null,person uuid not null,branch uuid not null,
 observed_from timestamptz not null default now(), ended_at timestamptz,
 foreign key(org,person) references profiles(org,id),foreign key(org,branch) references branches(org,id)
);
create unique index membership_current on branch_membership_history(org,person,branch) where ended_at is null;
insert into branch_membership_history(org,person,branch) select org,person,branch from memberships;
create function internal.membership_period() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op <> 'INSERT' then update branch_membership_history set ended_at=clock_timestamp() where org=old.org and person=old.person and branch=old.branch and ended_at is null;
 update role_assignments set revoked_at=now() where org=old.org and person=old.person and branch=old.branch and revoked_at is null; end if;
 if tg_op <> 'DELETE' then insert into branch_membership_history(org,person,branch) values(new.org,new.person,new.branch); end if;
 return null;
end $$;
create trigger membership_period after insert or delete or update on memberships for each row execute function internal.membership_period();

create function internal.assigned_right(p profiles,cap text,b uuid) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and (p.role<>'viewer' or cap='audit.view') and exists(
 select from role_assignments a join app_role_permissions rp on rp.role_code=a.role_code
 where a.person=p.id and a.org=p.org and rp.permission=cap and a.revoked_at is null and a.valid_from<=now()
 and (a.valid_until is null or a.valid_until>now()) and (a.branch is null or (a.branch=b and exists(
 select from memberships m join branches br on br.id=m.branch where m.person=p.id and m.branch=b and br.active))))
$$;
alter function internal.right_at(text,uuid,uuid) rename to legacy_right_at;
create function internal.right_at(right_name text,o uuid,b uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p where p.org=o and (
 internal.legacy_right_at(right_name,o,b) or internal.assigned_right(p,right_name,b)))
$$;
-- Rebind policies previously bound by function OID to the legacy evaluator.
alter policy task_new on tasks with check(creator=auth.uid() and internal.right_at('task.create',org,branch)
 and (assignee=auth.uid() or internal.right_at('task.assign',org,branch)));
alter policy audit_read on audit_logs using(internal.right_at('audit.view',org));
alter policy event_new on events with check(creator=auth.uid() and org=(internal.me()).org
 and exists(select from branches b where b.id=events.branch and b.active)
 and ((visibility='Private' and (internal.me()).role<>'viewer') or internal.right_at('event.create',org,branch)));
alter function internal.visible(events,profiles) rename to visible_candidate;
create function internal.visible(e events,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select internal.visible_candidate(e,p)
$$;
create or replace function internal.editable(e events) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p join branches b on b.id=e.branch where p.org=e.org and b.active and
 ((e.visibility='Private' and e.creator=p.id and p.role<>'viewer') or (e.visibility<>'Private' and
 internal.right_at('event.update',e.org,e.branch) and internal.visible_candidate(e,p))))
$$;
create or replace function internal.task_visible(t tasks,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and p.org=t.org and (p.role in ('super','admin') or p.id=t.creator or p.id=t.assignee or
 exists(select from memberships m where m.person=p.id and m.branch=t.branch and
 (t.assignee is null or p.role='editor' or 'task.update'=any(p.permissions) or internal.assigned_right(p,'task.update',t.branch))))
$$;
create function public.my_scoped_permissions() returns table(permission text,branch uuid)
 language sql stable security definer set search_path=public as $$
 select distinct rp.permission,a.branch from internal.me() p join role_assignments a on a.org=p.org and a.person=p.id
 join app_role_permissions rp on rp.role_code=a.role_code where internal.assigned_right(p,rp.permission,a.branch)
 and a.revoked_at is null and a.valid_from<=now() and (a.valid_until is null or a.valid_until>now())
$$;
create function public.assign_role(person_id uuid,role_name text,branch_id uuid,starts_at timestamptz,ends_at timestamptz) returns uuid
 language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); assigned uuid; needs_branch boolean;
begin
 if not internal.admin(p.org) then raise exception 'Administrator required'; end if;
 select branch_required into needs_branch from app_roles where code=role_name;
 if not found or starts_at is null or not isfinite(starts_at) or (ends_at is not null and (not isfinite(ends_at) or ends_at<=starts_at)) or needs_branch<>(branch_id is not null)
 or not exists(select from profiles where org=p.org and id=person_id and active and (role<>'viewer' or role_name='auditor'))
 or (needs_branch and not exists(select from memberships m join branches b on b.id=m.branch where m.person=person_id and b.org=p.org and b.active and b.id=branch_id))
 then raise exception 'Invalid role, scope or validity period'; end if;
 insert into role_assignments(org,person,role_code,branch,valid_from,valid_until,assigned_by) values(p.org,person_id,role_name,branch_id,starts_at,ends_at,p.id) returning id into assigned;
 return assigned;
end $$;
create function public.revoke_role(assignment_id uuid) returns void language plpgsql security definer set search_path=public as $$
begin update role_assignments set revoked_at=now() where id=assignment_id and internal.admin(org) and revoked_at is null;
 if not found then raise exception 'Assignment unavailable'; end if;
end $$;
do $$ declare t text; begin foreach t in array array['app_permissions','app_roles','app_role_permissions','role_assignments','branch_membership_history'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
 execute format('grant select on %I to authenticated',t);
 end loop; end $$;
create policy permissions_read on app_permissions for select using((internal.me()).id is not null);
create policy roles_read on app_roles for select using((internal.me()).id is not null);
create policy mappings_read on app_role_permissions for select using((internal.me()).id is not null);
create policy assignments_read on role_assignments for select using(internal.admin(org) or (internal.me()).id=person);
create policy membership_history_read on branch_membership_history for select using(internal.admin(org) or (internal.me()).id=person);
create trigger assignment_audit after insert or update on role_assignments for each row execute function internal.audit_change();
create trigger assignment_revision after insert or update on role_assignments for each row execute function internal.touch();
revoke all on function public.assign_role(uuid,text,uuid,timestamptz,timestamptz),public.revoke_role(uuid),public.my_scoped_permissions() from public,anon;
grant execute on function public.assign_role(uuid,text,uuid,timestamptz,timestamptz),public.revoke_role(uuid),public.my_scoped_permissions() to authenticated;
create or replace function public.edit_member(person_id uuid,full_name text,account_role text,is_active boolean,rights text[],branch_ids uuid[]) returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); target profiles;
begin select * into target from profiles where id=person_id for update;
 if p.id is null or target.id is null or p.org<>target.org or p.id=target.id or target.role='super' or account_role not in ('admin','editor','member','viewer') then raise exception 'Account unavailable';end if;
 if not internal.admin(p.org) and (not ('user.manage'=any(p.permissions)) or target.role not in ('member','viewer') or account_role not in ('member','viewer') or cardinality(rights)>0 or cardinality(target.permissions)>0)
 then raise exception 'Account management permission required';end if;
 if length(trim(full_name)) not between 1 and 160 then raise exception 'Invalid display name';end if;
 update profiles set role=account_role,active=is_active,permissions=rights,display_name=trim(full_name) where id=person_id;
 delete from memberships where person=person_id and not(branch=any(coalesce(branch_ids,array[]::uuid[])));insert into memberships(org,branch,person) select target.org,b,person_id from unnest(branch_ids)b on conflict(branch,person) do nothing;
end $$;
