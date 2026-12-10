create table event_audience_users (
 org uuid not null,event_id uuid not null,person uuid not null,primary key(event_id,person),
 foreign key(org,event_id) references events(org,id) on delete cascade,foreign key(org,person) references profiles(org,id)
);
create table event_participants (like event_audience_users including all);
alter table event_participants add foreign key(org,event_id) references events(org,id) on delete cascade,
 add foreign key(org,person) references profiles(org,id);
create table event_audience_branches (
 org uuid not null,event_id uuid not null,branch uuid not null,primary key(event_id,branch),
 foreign key(org,event_id) references events(org,id) on delete cascade,foreign key(org,branch) references branches(org,id)
);
insert into event_audience_users select distinct org,id,unnest(audience) from events;
insert into event_audience_branches select distinct org,id,unnest(selected_branches) from events;
insert into event_participants select distinct org,id,unnest(participants) from events;
create function internal.sync_event_links() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if tg_op='INSERT' or old.audience is distinct from new.audience then
 delete from event_audience_users where event_id=new.id and not(person=any(new.audience));
 insert into event_audience_users select new.org,new.id,unnest(new.audience) on conflict do nothing; end if;
 if tg_op='INSERT' or old.selected_branches is distinct from new.selected_branches then
 delete from event_audience_branches where event_id=new.id and not(branch=any(new.selected_branches));
 insert into event_audience_branches select new.org,new.id,unnest(new.selected_branches) on conflict do nothing; end if;
 if tg_op='INSERT' or old.participants is distinct from new.participants then
 delete from event_participants where event_id=new.id and not(person=any(new.participants));
 insert into event_participants select new.org,new.id,unnest(new.participants) on conflict do nothing; end if;
 return null;
end $$;
create trigger aa_sync_event_links after insert or update of audience,selected_branches,participants on events for each row execute function internal.sync_event_links();
create or replace function internal.visible(e events,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and p.org=e.org and (p.id=e.creator or (e.visibility<>'Private' and
 (p.role in ('super','admin') or e.visibility='Organization' or
 (e.visibility='Selected users' and exists(select from event_audience_users where event_id=e.id and person=p.id))
 or exists(select from memberships m where m.person=p.id and ((e.visibility='Branch' and m.branch=e.branch)
 or (e.visibility='Selected branches' and exists(select from event_audience_branches a where a.event_id=e.id and a.branch=m.branch)))))))
$$;
do $$ begin
 if exists(select from events e join profiles p on p.org=e.org where internal.visible(e,p) is distinct from internal.visible_candidate(e,p))
 then raise exception 'Event audience parity check failed'; end if;
end $$;
alter policy event_read on events using(internal.visible(events,internal.me()));
do $$ declare t text; begin foreach t in array array['event_audience_users','event_audience_branches','event_participants'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
 execute format('grant select on %I to authenticated',t);
 execute format('create policy visible_parent on %I for select using(exists(select from events e where e.id=event_id))',t);
end loop;end $$;

-- Derived values keep all existing status writes atomic. Historical uncertainty is explicit.
alter table events
 add publication_state text generated always as (case when status='Draft' then 'Draft' else 'Published' end) stored,
 add scheduling_state text generated always as (case status when 'Forecast' then 'Tentative' when 'Postponed' then 'Postponed' when 'Cancelled' then 'Cancelled' when 'Confirmed' then 'Confirmed' else 'Unspecified' end) stored,
 add completion_state text generated always as (case status when 'Completed' then 'Completed' when 'In Progress' then 'In progress' else 'Unspecified' end) stored;

-- Absence of a delegation means the creator holds responsibility. No mass event UPDATE or reminder rescheduling.
create table event_responsibilities (
 org uuid not null,event_id uuid primary key,person uuid not null,
 foreign key(org,event_id) references events(org,id) on delete cascade,foreign key(org,person) references profiles(org,id)
);
alter table event_responsibilities enable row level security;
revoke all on event_responsibilities from public,anon,authenticated;
grant select on event_responsibilities to authenticated;
create policy responsibility_read on event_responsibilities for select using(exists(select from events e where e.id=event_id));
create function public.set_event_owner(item uuid,expected_version int,person_id uuid) returns void language plpgsql security definer set search_path=public as $$
declare e events; candidate profiles;
begin
 select * into e from events where id=item for update;
 if e.id is null or not coalesce(internal.editable(e),false) then raise exception 'Event unavailable';end if;
 if expected_version is distinct from e.version then raise exception 'Event changed. Reopen its latest version.';end if;
 select * into candidate from profiles where id=person_id and org=e.org and active;
 if not coalesce(internal.visible(e,candidate),false) then raise exception 'Owner must be able to view the event';end if;
 insert into event_responsibilities values(e.org,e.id,person_id) on conflict(event_id) do update set person=excluded.person;
 update events set title=title where id=e.id;
 insert into audit_logs(org,actor,action,entity,record_id) values(e.org,auth.uid(),'Responsibility assigned','events',e.id::text);
end $$;
revoke all on function public.set_event_owner(uuid,int,uuid) from public,anon;
grant execute on function public.set_event_owner(uuid,int,uuid) to authenticated;
