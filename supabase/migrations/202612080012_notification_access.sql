create function internal.task_visible(t tasks,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and p.org=t.org and (p.role in ('super','admin') or p.id=t.creator or p.id=t.assignee or exists(select from memberships m where m.person=p.id and m.branch=t.branch and (t.assignee is null or p.role='editor' or 'task.update'=any(p.permissions))))
$$;
drop policy task_read on tasks;
create policy task_read on tasks for select using(internal.task_visible(tasks,internal.me()));
create or replace function public.mark_notification(item uuid,ack boolean default false) returns void language plpgsql security definer set search_path=public as $$
declare n notifications; p profiles=internal.me();
begin select * into n from notifications where id=item and person=p.id and org=p.org and due<=now() and state<>'Superseded'
 and (event_id is null or exists(select from events e where e.id=event_id and internal.visible(e,p)))
 and (task_id is null or exists(select from tasks t where t.id=task_id and internal.task_visible(t,p))) for update;
 if n.id is null then raise exception 'Notification unavailable';end if;
 update notifications set read_at=coalesce(read_at,now()),acknowledged_at=case when ack then coalesce(acknowledged_at,now()) else acknowledged_at end where id=item;
 if ack and n.acknowledged_at is null then insert into audit_logs(org,actor,action,entity,record_id) values(n.org,p.id,'Acknowledged','notifications',item::text);end if;end $$;
create function internal.important_alert() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles;
begin if new.priority='Normal' or new.archived or new.ends<=now() or new.status in ('Draft','Cancelled','Completed','Postponed','Forecast') then return new;end if;
 if tg_op='INSERT' or new.priority<>old.priority or old.status in ('Draft','Forecast') then
 for p in select * from profiles where org=new.org and internal.visible(new,profiles) loop
 perform internal.queue(new.org,p.id,new.id,null,new.priority||' event',now(),concat_ws('/',new.id,p.id,new.version,'importance'));end loop;end if;return new;end $$;
create trigger priority_alert after insert or update on events for each row execute function internal.important_alert();
create function internal.valid_target() returns trigger language plpgsql as $$
begin if (new.visibility='Selected users' and cardinality(new.audience)=0) or (new.visibility='Selected branches' and cardinality(new.selected_branches)=0) then raise exception 'Select at least one recipient'; end if;return new;end $$;
create trigger audience_target before insert or update on events for each row execute function internal.valid_target();
