alter table organizations add column active boolean not null default true, add column created_at timestamptz not null default now();
create or replace function internal.me() returns profiles language sql stable security definer set search_path=public as
$$ select p from profiles p join organizations o on o.id=p.org where p.id=auth.uid() and p.active and o.active and internal.session_verified() $$;
create function internal.right_at(right_name text,o uuid,b uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p where p.org=o and (p.role in ('admin','super') or
 (right_name=any(p.permissions) and (b is null or internal.member_of(b))) or
 (p.role='editor' and internal.member_of(b) and right_name in ('event.create','event.update','event.publish','event.cancel','event.delete','event.mark_important','task.create','task.assign','task.update'))))
$$;
drop policy branch_new on branches;
drop policy branch_edit on branches;
create policy branch_new on branches for insert with check(internal.right_at('branch.manage',org));
create policy branch_edit on branches for update using(internal.right_at('branch.manage',org));
drop policy audit_read on audit_logs;
create policy audit_read on audit_logs for select using(internal.right_at('audit.view',org));
drop policy task_new on tasks;
drop policy task_edit on tasks;
create policy task_new on tasks for insert with check(creator=auth.uid() and internal.right_at('task.create',org,branch)
 and (assignee=auth.uid() or internal.right_at('task.assign',org,branch)));
create policy task_edit on tasks for update using(internal.right_at('task.update',org,branch));
create function internal.task_assignment() returns trigger language plpgsql set search_path=public as $$
begin if auth.uid() is not null and new.assignee is distinct from old.assignee and not internal.right_at('task.assign',new.org,new.branch) then raise exception 'Assignment unavailable'; end if;return new;end $$;
create trigger task_assignment before update on tasks for each row execute function internal.task_assignment();
create function internal.event_rights() returns trigger language plpgsql set search_path=public as $$
begin if auth.uid() is null or new.visibility='Private' then return new;end if;
 if new.priority<>'Normal' and (tg_op='INSERT' or new.priority<>old.priority) and not internal.right_at('event.mark_important',new.org,new.branch) then raise exception 'Priority permission required';end if;
 if tg_op='UPDATE' then
 if new.status='Cancelled' and old.status<>new.status and not internal.right_at('event.cancel',new.org,new.branch) then raise exception 'Cancellation permission required';end if;
 if new.archived<>old.archived and not internal.right_at('event.delete',new.org,new.branch) then raise exception 'Archive permission required';end if;
 if old.status in ('Draft','Forecast') and new.status='Confirmed' and not internal.right_at('event.publish',new.org,new.branch) then raise exception 'Publishing permission required';end if;
 end if;return new; end $$;
create trigger event_rights before insert or update on events for each row execute function internal.event_rights();
create function public.list_organizations() returns table(id uuid,name text,active boolean) language sql stable security definer set search_path=public as $$
 select o.id,o.name,o.active from organizations o where (internal.me()).role='super' order by o.name
$$;
create function public.activate_organization(target uuid,enabled boolean) returns void language plpgsql security definer set search_path=public as $$
begin if (internal.me()).role is distinct from 'super' or target=(internal.me()).org then raise exception 'Organization unavailable';end if;
 update organizations set active=enabled where id=target;end $$;
create function public.announce(message text) returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me();r profiles;key uuid=gen_random_uuid();
begin if not internal.admin(p.org) or length(trim(message)) not between 1 and 150 then raise exception 'Announcement unavailable';end if;
 for r in select * from profiles where active and org=p.org loop perform internal.queue(p.org,r.id,null,null,'Announcement · '||message,now(),concat_ws('/',key,r.id));end loop;end $$;
