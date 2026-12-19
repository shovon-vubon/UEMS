-- Emergency reversal after retiring 2.2 clients. Apply as a new forward migration.
drop policy staff_shared on events;
drop policy staff_direct on tasks;
drop trigger active_assignee on tasks;
drop trigger check_staff_event on events;
drop function internal.check_staff_event();
drop function public.event_unread();
drop function public.read_event_page(uuid[]);
create or replace function internal.editable(e events) returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from internal.me() p join branches b on b.id=e.branch where p.org=e.org and b.active and
 ((e.visibility='Private' and e.creator=p.id and p.role<>'viewer') or (e.visibility<>'Private' and
 internal.right_at('event.update',e.org,e.branch) and internal.visible_candidate(e,p))))
$$;
create or replace function internal.task_assignment() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin if auth.uid() is not null and new.assignee is distinct from old.assignee and not internal.right_at('task.assign',new.org,new.branch) then raise exception 'Assignment unavailable'; end if;return new;end $$;
create or replace function internal.event_rights() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin if auth.uid() is null or new.visibility='Private' then return new;end if;
 if new.priority<>'Normal' and (tg_op='INSERT' or new.priority<>old.priority) and not internal.right_at('event.mark_important',new.org,new.branch) then raise exception 'Priority permission required';end if;
 if tg_op='UPDATE' then
 if new.status='Cancelled' and old.status<>new.status and not internal.right_at('event.cancel',new.org,new.branch) then raise exception 'Cancellation permission required';end if;
 if new.archived<>old.archived and not internal.right_at('event.delete',new.org,new.branch) then raise exception 'Archive permission required';end if;
 if old.status in ('Draft','Forecast') and new.status='Confirmed' and not internal.right_at('event.publish',new.org,new.branch) then raise exception 'Publishing permission required';end if;
 end if;return new; end $$;
create or replace function public.edit_task(item uuid, expected_version integer, patch jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor profiles=internal.me(); prior tasks; proposed tasks;
begin
  select * into prior from tasks where id=item and org=actor.org for update;
  if prior.id is null or not coalesce(internal.task_visible(prior,actor),false)
    or actor.role='viewer' then raise exception 'Task unavailable'; end if;
  if not (prior.personal and prior.creator=actor.id) and not internal.right_at('task.update',prior.org,prior.branch) then
    if not coalesce(patch=jsonb_build_object('status',patch->>'status')
      and patch->>'status' in ('Pending','In Progress','Completed') and prior.status<>'Cancelled'
      and (prior.assignee=actor.id or (prior.assignee is null and internal.member_of(prior.branch))),false)
    then raise exception 'Task unavailable'; end if;
  end if;
  if prior.version is distinct from expected_version then raise exception 'This task changed. Reopen its latest version.'; end if;
  if jsonb_typeof(patch) is distinct from 'object' or patch='{}'::jsonb or
    (patch - array['title','description','starts','due','assignee','event_id','priority','status','reminder_minutes']) <> '{}'::jsonb
  then raise exception 'Invalid task changes'; end if;
  proposed=jsonb_populate_record(prior,patch);
  update tasks set title=proposed.title,description=proposed.description,starts=proposed.starts,due=proposed.due,
    assignee=proposed.assignee,event_id=proposed.event_id,priority=proposed.priority,status=proposed.status,
    reminder_minutes=proposed.reminder_minutes where id=item;
end $$;
create or replace function public.widget_agenda(device_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles;zone text;items jsonb;
begin select u.* into p from profiles u join internal.widget_access a on a.person=u.id join organizations o on o.id=u.org
 where u.active and o.active and a.expires>now() and a.fingerprint=sha256(convert_to(device_token,'UTF8'));
 if p.id is null then raise exception 'Device access expired';end if;select timezone into zone from organizations where id=p.org;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts),'[]'::jsonb) into items from
 (select e.id,e.title,e.starts,e.ends,e.all_day,e.priority,b.color from events e join branches b on b.id=e.branch where e.org=p.org and e.ends>=now()
 and e.starts<now()+interval '7 days' and not e.archived and e.status not in ('Draft','Cancelled') and internal.visible(e,p) order by e.starts limit 4) q;
 return jsonb_build_object('zone',zone,'can_create',p.role <> 'viewer','events',items);end $$;
do $$
begin
  if to_regclass('storage.objects') is not null then
    alter policy read_calendar_widget_installer on storage.objects using (
      bucket_id='uems-widget-pilot' and name in ('uems-widget-pilot-1.1.apk','uems-widget-pilot-1.2.apk')
      and (select (internal.me()).id) is not null);
  end if;
end $$;
