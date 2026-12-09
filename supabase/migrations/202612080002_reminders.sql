create table personal_reminders (
 id uuid primary key default gen_random_uuid(), org uuid not null, event_id uuid not null, person uuid not null default auth.uid(),
 fire_at timestamptz not null, unique(event_id,person,fire_at), foreign key(org,event_id) references events(org,id) on delete cascade,
 foreign key(org,person) references profiles(org,id)
);
create table notifications (
 id uuid primary key default gen_random_uuid(), org uuid not null, person uuid not null, event_id uuid, task_id uuid,
 kind text not null, due timestamptz not null, dedup text not null unique, state text not null default 'Queued',
 attempts int not null default 0, available timestamptz not null, lease uuid, read_at timestamptz, acknowledged_at timestamptz,
 foreign key(org,event_id) references events(org,id) on delete cascade, foreign key(org,task_id) references tasks(org,id) on delete cascade,
 foreign key(org,person) references profiles(org,id)
);
create index notification_due on notifications(available) where state in ('Queued','Dispatch attempted');
create table push_devices (
 id uuid primary key default gen_random_uuid(), org uuid not null, person uuid not null default auth.uid(), endpoint text unique not null,
 p256dh text not null, auth text not null, updated timestamptz default now(), foreign key(org,person) references profiles(org,id)
);
create table push_attempts(id bigint generated always as identity primary key, notification uuid references notifications on delete cascade,
 device uuid, occurred timestamptz default now(), result text not null);
alter table personal_reminders enable row level security;
alter table notifications enable row level security;
alter table push_devices enable row level security;
alter table push_attempts enable row level security;
revoke all on personal_reminders,notifications,push_devices,push_attempts from anon,authenticated;
grant select,insert on personal_reminders to authenticated;
grant select on notifications to authenticated;
grant select,delete on push_devices to authenticated;
grant insert on push_devices to authenticated;
create policy personal on personal_reminders using(org=(internal.me()).org and person=auth.uid() and exists(select from events where id=event_id));
create policy devices on push_devices using(org=(internal.me()).org and person=auth.uid()) with check(org=(internal.me()).org and person=auth.uid()
 and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com|fcm\.googleapis\.com)/' and length(endpoint)<4096);
create policy inbox on notifications for select using(org=(internal.me()).org and (person=auth.uid() or internal.admin(org))
 and (event_id is null or exists(select from events where id=event_id)) and (task_id is null or exists(select from tasks where id=task_id))
 and (due<=now() or internal.admin(org)) and state<>'Superseded');
create function internal.queue(o uuid,p uuid,e uuid,t uuid,k text,d timestamptz,key text) returns void language sql set search_path=public as $$
 insert into notifications(org,person,event_id,task_id,kind,due,available,dedup) values(o,p,e,t,k,d,d,key)
 on conflict(dedup) do nothing
$$;
create function internal.event_jobs() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles; minutes int; d timestamptz; k text;
begin
 update notifications set state='Superseded',lease=null where event_id=new.id and state in ('Queued','Dispatch attempted');
 if new.archived or new.status in ('Completed','Draft') then return new; end if;
 for p in select * from profiles where org=new.org and internal.visible(new,profiles) loop
 if tg_op='UPDATE' and (new.status='Cancelled' or new.starts<>old.starts) then
 k=case when new.status='Cancelled' then 'Event cancelled' else 'Event rescheduled' end;
 perform internal.queue(new.org,p.id,new.id,null,k,now(),concat_ws('/',new.id,new.version,p.id,k)); end if;
 if new.status not in ('Cancelled','Postponed') then
 foreach minutes in array new.reminders loop d=new.starts-make_interval(mins=>minutes);
 if d>=now() then perform internal.queue(new.org,p.id,new.id,null,new.priority||' event reminder',d,concat_ws('/',new.id,new.version,p.id,minutes)); end if;
 end loop;
 for d in select fire_at from personal_reminders where event_id=new.id and person=p.id and fire_at>=now() loop
 perform internal.queue(new.org,p.id,new.id,null,'Personal reminder',d,concat_ws('/',new.id,new.version,p.id,d)); end loop;
 end if;
 end loop; return new; end $$;
create trigger event_jobs after insert or update on events for each row execute function internal.event_jobs();
create function internal.personal_job() returns trigger language plpgsql security definer set search_path=public as $$
begin if exists(select from events where id=new.event_id and not archived and status not in ('Cancelled','Completed','Postponed')) then
 perform internal.queue(new.org,new.person,new.event_id,null,'Personal reminder',new.fire_at,new.id::text); end if; return new; end $$;
create trigger personal_job after insert on personal_reminders for each row execute function internal.personal_job();
create function internal.task_jobs() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles; k text; d timestamptz;
begin update notifications set state='Superseded',lease=null where task_id=new.id and state in ('Queued','Dispatch attempted');
 if new.status in ('Cancelled','Completed') then return new; end if;
 for p in select * from profiles where org=new.org and active and (id=new.assignee or
 (new.assignee is null and exists(select from memberships where person=profiles.id and branch=new.branch))) loop
 foreach k in array array['New task assigned','Task deadline approaching','Task overdue'] loop
 d=case k when 'New task assigned' then now() when 'Task overdue' then greatest(now(),new.due) else new.due-interval '15 minutes' end;
 if d>=now() then perform internal.queue(new.org,p.id,null,new.id,k,d,concat_ws('/',new.id,p.id,k,txid_current())); end if;
 end loop; end loop; return new; end $$;
create trigger task_jobs after insert or update on tasks for each row execute function internal.task_jobs();
create function public.mark_notification(item uuid,ack boolean default false) returns void language plpgsql security definer set search_path=public as $$
declare n notifications;
begin select * into n from notifications where id=item and person=auth.uid() and org=(internal.me()).org and due<=now() and state<>'Superseded'
 and (event_id is null or exists(select from events e where e.id=event_id and internal.visible(e,internal.me()))) for update;
 if n.id is null then raise exception 'Notification unavailable'; end if;
 update notifications set read_at=coalesce(read_at,now()),acknowledged_at=case when ack then coalesce(acknowledged_at,now()) else acknowledged_at end where id=item;
 if ack and n.acknowledged_at is null then insert into audit_logs(org,actor,action,entity,record_id) values(n.org,auth.uid(),'Acknowledged','notifications',item::text); end if; end $$;
create function public.claim_notifications(batch int) returns setof notifications language sql security definer set search_path=public as $$
 with picked as (select id from notifications where available<=now() and state in ('Queued','Dispatch attempted') order by available limit least(batch,50) for update skip locked)
 update notifications n set state='Dispatch attempted',attempts=attempts+1,lease=gen_random_uuid(),available=now()+interval '5 minutes' from picked
 where picked.id=n.id returning n.*
$$;
create function public.dispatch_allowed(item uuid,token uuid) returns boolean language sql security definer set search_path=public as $$
 select exists(select from notifications n join profiles p on p.id=n.person left join events e on e.id=n.event_id left join tasks t on t.id=n.task_id
 where n.id=item and n.lease=token and n.state='Dispatch attempted' and p.active and p.org=n.org
 and (e.id is null or (internal.visible(e,p) and not e.archived and (n.kind='Event cancelled' or e.status not in ('Cancelled','Postponed','Completed'))))
 and (t.id is null or (t.status not in ('Cancelled','Completed') and (t.assignee=p.id or (t.assignee is null and exists(select from memberships where branch=t.branch and person=p.id))))));
$$;
revoke all on function public.claim_notifications(int),public.dispatch_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.claim_notifications(int),public.dispatch_allowed(uuid,uuid) to service_role;
grant all on all tables in schema public to service_role;
grant usage,select on all sequences in schema public to service_role;
create trigger notification_revision after insert or update on notifications for each row execute function internal.touch();
