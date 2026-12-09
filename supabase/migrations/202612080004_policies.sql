create function public.test_notification() returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); begin if p.id is null then raise exception 'Sign in required'; end if;
 perform internal.queue(p.org,p.id,null,null,'Device test',now(),concat_ws('/',p.id,'test',date_trunc('minute',now()))); end $$;
create function public.log_export() returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); begin if p.id is null or not(internal.admin(p.org) or 'report.export'=any(p.permissions)) then raise exception 'Export unavailable'; end if;
 insert into audit_logs(org,actor,action,entity) values(p.org,p.id,'Export','reports'); end $$;
alter table organizations add column offline_minutes integer not null default 0 check(offline_minutes between 0 and 1440);
alter table events add column offline_allowed boolean not null default false;
grant update(offline_minutes) on organizations to authenticated;
grant update(offline_allowed) on events to authenticated;
create function public.clean_retained_data() returns void language plpgsql security definer set search_path=public as $$
begin delete from notifications n using organizations o where n.org=o.id and n.due<now()-make_interval(days=>o.retention_days);
 delete from push_devices d using organizations o where d.org=o.id and d.updated<now()-make_interval(days=>o.retention_days);
end $$;
revoke all on function public.clean_retained_data() from public,anon,authenticated;
grant execute on function public.clean_retained_data() to service_role;
-- Enforce conflict checks for ordinary API callers, including callers bypassing the UI.
revoke update(branch,title,description,location,starts,ends,all_day,priority,status,visibility,audience,selected_branches,reminders,archived,offline_allowed) on events from authenticated;
create function public.edit_event(item uuid,expected_version int,patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare prior events; proposed events;
begin select * into prior from events where id=item for update;
 if prior.id is null or not coalesce(internal.editable(prior),false) then raise exception 'Event unavailable'; end if;
 if prior.version<>expected_version then raise exception 'This event changed. Close and reopen its latest version.'; end if;
 if exists(select from jsonb_object_keys(patch) k where k not in ('branch','title','description','location','starts','ends','all_day','priority','status','visibility','audience','selected_branches','reminders','archived','offline_allowed')) then raise exception 'Invalid event field'; end if;
 proposed=jsonb_populate_record(prior,patch);
 if not coalesce(internal.editable(proposed),false) then raise exception 'Destination unavailable'; end if;
 update events set branch=proposed.branch,title=proposed.title,description=proposed.description,location=proposed.location,
 starts=proposed.starts,ends=proposed.ends,all_day=proposed.all_day,priority=proposed.priority,status=proposed.status,
 visibility=proposed.visibility,audience=proposed.audience,selected_branches=proposed.selected_branches,reminders=proposed.reminders,
 archived=proposed.archived,offline_allowed=proposed.offline_allowed where id=item; end $$;
