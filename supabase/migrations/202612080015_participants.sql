alter table events add column participants uuid[] not null default '{}';
create function internal.check_participants() returns trigger language plpgsql security definer set search_path=public as $$
begin if exists(select from unnest(new.participants) participant where not exists(select from profiles where org=new.org and id=participant)) then raise exception 'Participant unavailable';end if;return new;end $$;
create trigger check_participants before insert or update on events for each row execute function internal.check_participants();
create or replace function public.edit_event(item uuid,expected_version int,patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare prior events; proposed events;
begin select * into prior from events where id=item for update;
 if prior.id is null or not coalesce(internal.editable(prior),false) then raise exception 'Event unavailable'; end if;
 if prior.version<>expected_version then raise exception 'This event changed. Close and reopen its latest version.'; end if;
 if exists(select from jsonb_object_keys(patch) k where k not in ('branch','title','description','location','starts','ends','all_day','priority','status','visibility','audience','selected_branches','reminders','archived','offline_allowed','participants')) then raise exception 'Invalid event field'; end if;
 proposed=jsonb_populate_record(prior,patch);
 if not coalesce(internal.editable(proposed),false) then raise exception 'Destination unavailable'; end if;
 update events set branch=proposed.branch,title=proposed.title,description=proposed.description,location=proposed.location,
 starts=proposed.starts,ends=proposed.ends,all_day=proposed.all_day,priority=proposed.priority,status=proposed.status,
 visibility=proposed.visibility,audience=proposed.audience,selected_branches=proposed.selected_branches,reminders=proposed.reminders,
 archived=proposed.archived,participants=proposed.participants,offline_allowed=proposed.offline_allowed where id=item; end $$;
