alter table organizations add column cancelled_days int not null default 365 check(cancelled_days>=7),
 add column task_days int not null default 365 check(task_days>=7),add column audit_days int not null default 730 check(audit_days>=30),
 add column device_days int not null default 180 check(device_days>=7);
grant update(cancelled_days,task_days,audit_days,device_days) on organizations to authenticated;
alter table tasks add column updated timestamptz not null default now();
create or replace function internal.task_stamp() returns trigger language plpgsql as $$
begin new.updated=now();new.completed_at=case when new.status='Completed' then coalesce(old.completed_at,now()) end; return new; end $$;
create or replace function public.clean_retained_data() returns void language plpgsql security definer set search_path=public as $$
begin delete from notifications n using organizations o where n.org=o.id and n.due<now()-make_interval(days=>o.retention_days);
 delete from push_devices d using organizations o where d.org=o.id and d.updated<now()-make_interval(days=>o.device_days);
 delete from tasks t using organizations o where t.org=o.id and t.status in ('Completed','Cancelled') and t.updated<now()-make_interval(days=>o.task_days);
 delete from events e using organizations o where e.org=o.id and e.status='Cancelled' and e.updated<now()-make_interval(days=>o.cancelled_days) and not exists(select from tasks where event_id=e.id);
 delete from audit_logs a using organizations o where a.org=o.id and a.occurred<now()-make_interval(days=>o.audit_days);
end $$;
