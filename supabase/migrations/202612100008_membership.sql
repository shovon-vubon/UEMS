alter table app_roles add column assignable boolean not null default true;
insert into app_roles(code,label,branch_required,assignable) values
 ('super','System administrator',false,false),('admin','Organization administrator',false,false),
 ('editor','Branch editor',true,false),('member','Staff member',false,false),('viewer','Viewer',false,false);
insert into app_role_permissions select r.code,p.code from app_roles r cross join app_permissions p where r.code in ('admin','super');
insert into app_role_permissions select 'editor',code from app_permissions where code in ('event.create','event.update','event.publish','event.cancel','event.delete','event.mark_important','task.create','task.assign','task.update');
create table organization_memberships (
 org uuid not null,person uuid not null,base_role text not null references app_roles,active boolean not null,designation text,
 observed_from timestamptz not null default now(),primary key(org,person), foreign key(org,person) references profiles(org,id) on delete cascade
);
create table membership_permissions (
 org uuid not null,person uuid not null,permission text not null references app_permissions,
 primary key(org,person,permission),foreign key(org,person) references organization_memberships on delete cascade
);
insert into organization_memberships(org,person,base_role,active,designation) select org,id,role,active,designation from profiles;
insert into membership_permissions select distinct p.org,p.id,c.code from profiles p join app_permissions c on c.code=any(p.permissions)
 where c.code not in ('roles.assign','records.write','records.review') and (p.role<>'viewer' or c.code in ('audit.view','report.view','report.export'));
create function internal.project_membership() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into organization_memberships(org,person,base_role,active,designation) values(new.org,new.id,new.role,new.active,new.designation)
 on conflict(org,person) do update set base_role=excluded.base_role,active=excluded.active,designation=excluded.designation;
 delete from membership_permissions where org=new.org and person=new.id;
 insert into membership_permissions select new.org,new.id,code from app_permissions where code=any(new.permissions)
 and code not in ('roles.assign','records.write','records.review') and (new.role<>'viewer' or code in ('audit.view','report.view','report.export'));
 return null;
end $$;
create trigger aa_project_membership after insert or update of permissions,role,active,designation on profiles for each row execute function internal.project_membership();
alter table organization_memberships enable row level security;
alter table membership_permissions enable row level security;
revoke all on organization_memberships,membership_permissions from public,anon,authenticated;
grant select on organization_memberships,membership_permissions to authenticated;
create policy organization_roster on organization_memberships for select using(org=(internal.me()).org);
create policy permission_review on membership_permissions for select using(person=(internal.me()).id or internal.admin(org));
create or replace function internal.legacy_right_at(right_name text,o uuid,b uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p join organization_memberships m on m.person=p.id and m.org=p.org
 where m.active and m.org=o and (
 exists(select from app_role_permissions rp where rp.role_code=m.base_role and rp.permission=right_name
 and (m.base_role<>'editor' or internal.member_of(b))) or
 (exists(select from membership_permissions mp where mp.org=o and mp.person=p.id and mp.permission=right_name) and (b is null or internal.member_of(b)))))
$$;

alter table profiles add column version int not null default 1;
alter table branches add column version int not null default 1;
alter table organizations add column version int not null default 1;
create function internal.bump_version() returns trigger language plpgsql set search_path=public as $$
begin new.version=case when tg_op='INSERT' then 1 else old.version+1 end;return new;end $$;
do $$ declare t text; begin foreach t in array array['profiles','branches','organizations'] loop
 execute format('create trigger entity_version before insert or update on %I for each row execute function internal.bump_version()',t);
end loop;end $$;
create function public.edit_branch(item uuid,expected_version int,patch jsonb) returns void language plpgsql security invoker set search_path=public as $$
declare b branches;
begin
 select * into b from branches where id=item;
 if b.id is null or not internal.right_at('branch.manage',b.org) then raise exception 'Branch unavailable';end if;
 if jsonb_typeof(patch) is distinct from 'object' or patch-array['name','short_name','color','active','description','manager']<>'{}' then raise exception 'Invalid branch fields';end if;
 b=jsonb_populate_record(b,patch);
 update branches set name=b.name,short_name=b.short_name,color=b.color,active=b.active,description=b.description,manager=b.manager where id=item and version=expected_version;
 if not found then raise exception 'Branch changed. Reopen its latest version.';end if;
end $$;
create function public.edit_organization(item uuid,expected_version int,patch jsonb) returns void language plpgsql security invoker set search_path=public as $$
declare o organizations;
begin
 select * into o from organizations where id=item;
 if o.id is null or not internal.admin(item) then raise exception 'Organization unavailable';end if;
 if jsonb_typeof(patch) is distinct from 'object' or patch-array['name','timezone','color','logo','default_visibility','offline_minutes','retention_days','default_reminders']<>'{}' then raise exception 'Invalid organization fields';end if;
 o=jsonb_populate_record(o,patch);
 update organizations set name=o.name,timezone=o.timezone,color=o.color,logo=o.logo,default_visibility=o.default_visibility,offline_minutes=o.offline_minutes,
 retention_days=o.retention_days,default_reminders=o.default_reminders where id=item and version=expected_version;
 if not found then raise exception 'Organization changed. Reopen its latest version.';end if;
end $$;
create function public.edit_membership(person_id uuid,expected_version int,full_name text,account_role text,is_active boolean,rights text[],branch_ids uuid[],position_name text)
 returns void language plpgsql security definer set search_path=public as $$
declare target profiles;
begin
 select * into target from profiles where id=person_id and org=(internal.me()).org for update;
 if target.id is null then raise exception 'Account unavailable';end if;
 if target.version is distinct from expected_version then raise exception 'Account changed. Reopen its latest version.';end if;
 perform edit_member(person_id,full_name,account_role,is_active,rights,branch_ids);
 if target.designation is distinct from nullif(trim(position_name),'') then
 update profiles set designation=nullif(trim(position_name),'') where id=person_id;end if;
end $$;
revoke all on function public.edit_branch(uuid,int,jsonb),public.edit_organization(uuid,int,jsonb),public.edit_membership(uuid,int,text,text,boolean,text[],uuid[],text) from public,anon;
grant execute on function public.edit_branch(uuid,int,jsonb),public.edit_organization(uuid,int,jsonb),public.edit_membership(uuid,int,text,text,boolean,text[],uuid[],text) to authenticated;
create or replace function public.assign_role(person_id uuid,role_name text,branch_id uuid,starts_at timestamptz,ends_at timestamptz) returns uuid
 language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); assigned uuid; needs_branch boolean;
begin
 if not internal.admin(p.org) then raise exception 'Administrator required'; end if;
 select branch_required into needs_branch from app_roles where code=role_name and assignable;
 if not found or starts_at is null or not isfinite(starts_at) or (ends_at is not null and (not isfinite(ends_at) or ends_at<=starts_at)) or needs_branch<>(branch_id is not null)
 or not exists(select from profiles where org=p.org and id=person_id and active and (role<>'viewer' or role_name='auditor'))
 or (needs_branch and not exists(select from memberships m join branches b on b.id=m.branch where m.person=person_id and b.org=p.org and b.active and b.id=branch_id))
 then raise exception 'Invalid role, scope or validity period'; end if;
 insert into role_assignments(org,person,role_code,branch,valid_from,valid_until,assigned_by) values(p.org,person_id,role_name,branch_id,starts_at,ends_at,p.id) returning id into assigned;
 return assigned;
end $$;
