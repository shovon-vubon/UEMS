create table organizations (
 id uuid primary key default gen_random_uuid(), name text not null, timezone text not null default 'Asia/Dhaka',
 color text not null default '#174e3b' check(color ~ '^#[0-9A-Fa-f]{6}$'), logo text,
 default_reminders int[] not null default '{15}', retention_days int not null default 180 check(retention_days >= 7)
);
create table profiles (
 id uuid primary key references auth.users on delete cascade, org uuid not null references organizations,
 username text unique not null check(username ~ '^[a-z0-9_.-]{3,48}$'), display_name text not null,
 role text not null check(role in ('super','admin','editor','member','viewer')), active boolean not null default true,
 permissions text[] not null default '{}', unique(org,id)
);
create table branches (
 id uuid primary key default gen_random_uuid(), org uuid not null references organizations, name text not null, short_name text,
 description text not null default '', color text not null check(color ~ '^#[0-9A-Fa-f]{6}$'), active boolean not null default true,
 unique(org,name), unique(org,id)
);
create table memberships (
 org uuid not null, branch uuid not null, person uuid not null, primary key(branch,person),
 foreign key(org,branch) references branches(org,id), foreign key(org,person) references profiles(org,id)
);
create table events (
 id uuid primary key default gen_random_uuid(), org uuid not null references organizations, branch uuid not null,
 title text not null check(length(trim(title)) between 1 and 180), description text not null default '', location text not null default '',
 starts timestamptz not null, ends timestamptz not null check(ends>starts), all_day boolean not null default false,
 creator uuid not null default auth.uid(), modified_by uuid default auth.uid(), updated timestamptz not null default now(),
 version int not null default 1, priority text not null default 'Normal' check(priority in ('Normal','Important','Urgent')),
 status text not null default 'Confirmed' check(status in ('Draft','Forecast','Confirmed','In Progress','Completed','Postponed','Cancelled')),
 visibility text not null default 'Branch' check(visibility in ('Organization','Branch','Selected users','Selected branches','Private')),
 audience uuid[] not null default '{}', selected_branches uuid[] not null default '{}',
 reminders int[] not null default '{}', archived boolean not null default false,
 series_id uuid, unique(org,id), foreign key(org,branch) references branches(org,id), foreign key(org,creator) references profiles(org,id)
);
create index events_range on events(org,starts,ends);
create table tasks (
 id uuid primary key default gen_random_uuid(), org uuid not null, branch uuid not null, creator uuid not null default auth.uid(),
 title text not null check(length(trim(title)) between 1 and 180), description text not null default '', assignee uuid, event_id uuid,
 starts timestamptz default now(), due timestamptz not null, priority text not null default 'Normal' check(priority in ('Normal','Important','Urgent')),
 status text not null default 'Pending' check(status in ('Pending','In Progress','Completed','Cancelled')), completed_at timestamptz,
 unique(org,id), foreign key(org,branch) references branches(org,id), foreign key(org,creator) references profiles(org,id),
 foreign key(org,assignee) references profiles(org,id), foreign key(org,event_id) references events(org,id)
);
create index tasks_due on tasks(org,due);
create table audit_logs (
 id bigint generated always as identity primary key, org uuid not null references organizations, actor uuid, action text not null,
 entity text not null, record_id text, occurred timestamptz not null default now()
);
create schema if not exists internal;
revoke all on schema internal from public;
create function internal.me() returns profiles language sql stable security definer set search_path=public as
$$ select p from profiles p where id=auth.uid() and active $$;
create function internal.member_of(b uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select from memberships m join profiles p on p.id=m.person where m.branch=b and p.id=auth.uid() and p.active) $$;
create function internal.admin(o uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select from profiles where id=auth.uid() and active and org=o and role in ('super','admin')) $$;
create function internal.visible(e events,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and p.org=e.org and (e.creator=p.id or (e.visibility <> 'Private' and
 (p.role in ('super','admin') or e.visibility='Organization' or
 (e.visibility='Selected users' and p.id=any(e.audience)) or exists(select from memberships m where m.person=p.id and
 ((e.visibility='Branch' and m.branch=e.branch) or (e.visibility='Selected branches' and m.branch=any(e.selected_branches)))))))
$$;
create function internal.editable(e events) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from profiles p join branches b on b.id=e.branch where p.id=auth.uid() and p.active and p.org=e.org and b.active and (
 (e.visibility='Private' and p.id=e.creator and p.role <> 'viewer') or (e.visibility <> 'Private' and
 (p.role in ('super','admin') or ((p.role='editor' or 'event.update'=any(p.permissions)) and internal.member_of(e.branch) and internal.visible(e,p))))))
$$;
grant usage on schema internal to authenticated;
alter table organizations enable row level security;
alter table profiles enable row level security;
alter table branches enable row level security;
alter table memberships enable row level security;
alter table events enable row level security;
alter table tasks enable row level security;
alter table audit_logs enable row level security;
revoke all on organizations,profiles,branches,memberships,events,tasks,audit_logs from anon,authenticated;
grant select on organizations,profiles,branches,memberships,events,tasks,audit_logs to authenticated;
grant update(name,color,timezone,logo,default_reminders,retention_days) on organizations to authenticated;
grant insert,update(name,short_name,color,active,description) on branches to authenticated;
grant insert on events,tasks to authenticated;
grant update(branch,title,description,location,starts,ends,all_day,priority,status,visibility,audience,selected_branches,reminders,archived) on events to authenticated;
grant update(title,description,assignee,due,priority,status) on tasks to authenticated;
create policy org_read on organizations for select using(id=(internal.me()).org);
create policy org_edit on organizations for update using(internal.admin(id));
create policy people_read on profiles for select using(org=(internal.me()).org);
create policy branch_read on branches for select using(org=(internal.me()).org);
create policy branch_new on branches for insert with check(internal.admin(org));
create policy branch_edit on branches for update using(internal.admin(org));
create policy memberships_read on memberships for select using(org=(internal.me()).org);
create policy event_read on events for select using(internal.visible(events,internal.me()));
create policy event_new on events for insert with check(creator=auth.uid() and org=(internal.me()).org and
 exists(select from branches b where b.id=branch and b.active) and
 (internal.admin(org) or (visibility='Private' and (internal.me()).role<>'viewer') or
 (internal.member_of(branch) and ((internal.me()).role='editor' or 'event.create'=any((internal.me()).permissions)))));
create policy event_edit on events for update using(internal.editable(events)) with check(internal.editable(events));
create policy task_read on tasks for select using(org=(internal.me()).org and
 (internal.admin(org) or assignee=auth.uid() or creator=auth.uid() or (assignee is null and internal.member_of(branch))));
create policy task_new on tasks for insert with check(creator=auth.uid() and org=(internal.me()).org and
 (internal.admin(org) or ((internal.me()).role='editor' and internal.member_of(branch))));
create policy task_edit on tasks for update using(internal.admin(org) or ((internal.me()).role='editor' and internal.member_of(branch)));
create policy audit_read on audit_logs for select using(internal.admin(org));
create function public.set_task_status(task_id uuid,new_status text) returns void language plpgsql security definer set search_path=public as $$
begin
 update tasks t set status=new_status where id=task_id and org=(internal.me()).org and (internal.me()).role <> 'viewer'
 and (assignee=auth.uid() or (assignee is null and internal.member_of(branch)) or internal.admin(org));
 if not found then raise exception 'Task unavailable'; end if;
end $$;
create function internal.task_stamp() returns trigger language plpgsql as $$
begin new.completed_at=case when new.status='Completed' then coalesce(old.completed_at,now()) end; return new; end $$;
create trigger task_stamp before update on tasks for each row execute function internal.task_stamp();
create function internal.validate_event() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if exists(select from unnest(new.audience) u where not exists(select from profiles where org=new.org and id=u))
 or exists(select from unnest(new.selected_branches) b where not exists(select from branches where org=new.org and id=b))
 or exists(select from unnest(new.reminders) r where r is null or r not between 0 and 525600)
 or cardinality(new.reminders)>16 then raise exception 'Invalid recipients or reminders'; end if;
 if tg_op='UPDATE' then new.version=old.version+1; else new.version=1; end if;
 new.modified_by=coalesce(auth.uid(),new.creator); new.updated=now(); return new;
end $$;
create trigger validate_event before insert or update on events for each row execute function internal.validate_event();
create function internal.audit_change() returns trigger language plpgsql security definer set search_path=public as $$
declare data jsonb=to_jsonb(new);
begin insert into audit_logs(org,actor,action,entity,record_id) values(coalesce((data->>'org')::uuid,(data->>'id')::uuid),auth.uid(),tg_op,tg_table_name,coalesce(data->>'id',data->>'person')); return new; end $$;
do $$ declare t text; begin foreach t in array array['events','tasks','profiles','branches','memberships','organizations'] loop
 execute format('create trigger audit_change after insert or update on %I for each row execute function internal.audit_change()',t); end loop; end $$;
-- Broadcast a content-free revision so loss of access also invalidates the old UI.
create table revisions(org uuid primary key references organizations, revision bigint not null default 1);
alter table revisions enable row level security;
revoke all on revisions from anon,authenticated;
grant select on revisions to authenticated;
create policy revisions_read on revisions for select using(org=(internal.me()).org);
create function internal.touch() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into revisions(org) values(coalesce(new.org,old.org)) on conflict(org) do update set revision=revisions.revision+1; return null; end $$;
do $$ declare t text; begin foreach t in array array['events','tasks','profiles','branches','memberships'] loop
 execute format('create trigger revision after insert or update or delete on %I for each row execute function internal.touch()',t); end loop; end $$;
alter publication supabase_realtime add table revisions;
