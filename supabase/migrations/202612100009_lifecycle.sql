create table event_lifecycle (
 org uuid not null,event_id uuid primary key,
 publication text not null check(publication in ('Draft','Published')),
 scheduling text not null check(scheduling in ('Unspecified','Tentative','Confirmed','Postponed','Cancelled')),
 completion text not null check(completion in ('Unspecified','Not started','In progress','Completed','Not completed')),
 foreign key(org,event_id) references events(org,id) on delete cascade,
 check(publication<>'Draft' or completion in ('Unspecified','Not started')),
 check(scheduling<>'Cancelled' or completion not in ('In progress','Completed'))
);
create function internal.legacy_status(pub text,sched text,done text) returns text language sql immutable as $$
 select case when pub='Draft' then 'Draft' when sched in ('Cancelled','Postponed') then sched
 when done in ('In progress','Completed') then initcap(done) when sched='Tentative' then 'Forecast' else 'Confirmed' end
$$;
create function internal.sync_lifecycle() returns trigger language plpgsql security definer set search_path=public as $$
begin
 insert into event_lifecycle(org,event_id,publication,scheduling,completion)
 values(new.org,new.id,new.publication_state,new.scheduling_state,new.completion_state)
 on conflict(event_id) do update set publication=excluded.publication,scheduling=excluded.scheduling,completion=excluded.completion
 where internal.legacy_status(event_lifecycle.publication,event_lifecycle.scheduling,event_lifecycle.completion)<>new.status;
 return null;
end $$;
insert into event_lifecycle select org,id,publication_state,scheduling_state,completion_state from events;
create trigger aa_event_lifecycle after insert or update of status on events for each row execute function internal.sync_lifecycle();
alter table event_lifecycle enable row level security;
revoke all on event_lifecycle from public,anon,authenticated;
grant select on event_lifecycle to authenticated;
create policy lifecycle_read on event_lifecycle for select using(exists(select from events e where e.id=event_id));
create function public.change_lifecycle(item uuid,expected_version int,pub text,sched text,done text) returns void language plpgsql security definer set search_path=public as $$
declare e events; prior event_lifecycle;
begin
 select * into e from events where id=item for update;
 if e.id is null or not coalesce(internal.editable(e),false) then raise exception 'Event unavailable';end if;
 if e.version is distinct from expected_version then raise exception 'Event changed. Reopen its latest version.';end if;
 select * into prior from event_lifecycle where event_id=e.id;
 if e.visibility<>'Private' and ((pub is distinct from prior.publication and not internal.right_at('event.publish',e.org,e.branch))
 or (sched='Cancelled' and sched<>prior.scheduling and not internal.right_at('event.cancel',e.org,e.branch))) then raise exception 'Transition unavailable';end if;
 update event_lifecycle set publication=pub,scheduling=sched,completion=done where event_id=e.id;
 update events set status=internal.legacy_status(pub,sched,done) where id=e.id;
end $$;
create function public.restore_record_revision(item uuid,expected_version int,source_version int) returns void language plpgsql security definer set search_path=public as $$
declare r admin_records; previous jsonb;
begin
 select * into r from admin_records where id=item and creator=(internal.me()).id and internal.right_at('records.write',org) for update;
 if r.id is null or r.state<>'Draft' then raise exception 'Restore requires your editable draft';end if;
 if expected_version is distinct from r.version then raise exception 'Record changed. Reopen its latest version.';end if;
 select snapshot into previous from admin_records_history where parent_id=item and version=source_version and version<r.version;
 if previous is null then raise exception 'Revision unavailable';end if;
 update admin_records set title=previous->>'title',body=previous->>'body',updated_at=now(),version=version+1 where id=item;
 insert into audit_logs(org,actor,entity,record_id,action) values(r.org,auth.uid(),'admin_records',item::text,'Restored revision '||source_version);
end $$;
revoke all on function public.change_lifecycle(uuid,int,text,text,text),public.restore_record_revision(uuid,int,int) from public,anon;
grant execute on function public.change_lifecycle(uuid,int,text,text,text),public.restore_record_revision(uuid,int,int) to authenticated;
create or replace function internal.save_history() returns trigger language plpgsql security definer set search_path=public as $$
declare data jsonb=to_jsonb(new);
begin
 if tg_table_name='events' then data=data||jsonb_build_object('owner',coalesce((select person from event_responsibilities where event_id=new.id),new.creator));end if;
 execute format('insert into %I(org,parent_id,version,actor,snapshot) values($1,$2,$3,$4,$5)',tg_table_name||'_history')
 using new.org,new.id,new.version,auth.uid(),internal.record_snapshot(tg_table_name,data) ||
 case when tg_table_name='events' then coalesce((select jsonb_build_object('publication',publication,'scheduling',scheduling,'completion',completion) from event_lifecycle where event_id=new.id),'{}'::jsonb) else '{}'::jsonb end;
 return null;
end $$;
