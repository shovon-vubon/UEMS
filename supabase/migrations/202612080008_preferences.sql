alter table profiles add column push_enabled boolean not null default true;
grant update(push_enabled) on profiles to authenticated;
create policy own_preferences on profiles for update using(id=(internal.me()).id) with check(id=(internal.me()).id);
alter table organizations add column default_visibility text not null default 'Branch' check(default_visibility in ('Branch','Organization','Private'));
grant update(default_visibility) on organizations to authenticated;
create function public.notification_action(item uuid,operation text) returns void language plpgsql security definer set search_path=public as $$
declare n notifications;p profiles=internal.me();
begin select * into n from notifications where id=item and person=p.id and org=p.org and due<=now() and state<>'Superseded'
 and (event_id is null or exists(select from events e where e.id=event_id and internal.visible(e,p))) and
 (task_id is null or exists(select from tasks t where t.id=task_id and (t.creator=p.id or t.assignee=p.id or internal.admin(p.org) or (t.assignee is null and internal.member_of(t.branch))))) for update;
 if n.id is null then raise exception 'Notification unavailable';end if;
 if operation='Unread' then update notifications set read_at=null where id=item;
 elsif operation='Snooze' then perform internal.queue(n.org,n.person,n.event_id,n.task_id,'Personal reminder',now()+interval '10 minutes',concat_ws('/',item,'snooze',date_trunc('minute',now())));
 elsif operation='Read' then perform mark_notification(item,false);
 elsif operation='Acknowledge' then perform mark_notification(item,true);
 else raise exception 'Unknown action';end if;end $$;
create function public.rename_profile(person uuid,new_name text) returns void language plpgsql security definer set search_path=public as $$
begin update profiles set display_name=trim(new_name) where id=person and internal.admin(org) and length(trim(new_name)) between 1 and 160;
 if not found then raise exception 'Name change unavailable';end if;end $$;
alter table tasks add column reminder_minutes int not null default 15 check(reminder_minutes between 0 and 525600);
grant update(starts,reminder_minutes,event_id) on tasks to authenticated;
create function internal.check_task() returns trigger language plpgsql set search_path=public as $$
begin if tg_op='INSERT' and new.status='Completed' then new.completed_at=now();end if;
 if new.starts is not null and new.starts>new.due then new.starts=case when tg_op='INSERT' and new.starts=now() then null else new.starts end;
 if new.starts>new.due then raise exception 'Deadline must follow start';end if;end if;return new;end $$;
create trigger check_task before insert or update on tasks for each row execute function internal.check_task();

create or replace function internal.task_jobs() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles; k text; d timestamptz;
begin update notifications set state='Superseded',lease=null where task_id=new.id and state in ('Queued','Dispatch attempted');
 if new.status in ('Cancelled','Completed') then return new; end if;
 for p in select * from profiles where org=new.org and active and (id=new.assignee or
 (new.assignee is null and exists(select from memberships where person=profiles.id and branch=new.branch))) loop
 foreach k in array array['New task assigned','Task deadline approaching','Task overdue'] loop
 d=case k when 'New task assigned' then now() when 'Task overdue' then greatest(now(),new.due) else new.due-make_interval(mins=>new.reminder_minutes) end;
 if d>=now() then perform internal.queue(new.org,p.id,null,new.id,k,d,concat_ws('/',new.id,p.id,k,txid_current())); end if;
 end loop; end loop; return new; end $$;
