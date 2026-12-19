-- Preserve the V2 role path. Membership alone only grants authoring in an
-- active branch, never management of another person's events.
create policy staff_shared on events for insert to authenticated with check (
 creator=auth.uid() and org=(internal.me()).org and (internal.me()).role='member'
 and visibility in ('Organization','Selected users') and status='Confirmed'
 and not archived and internal.member_of(branch)
 and exists(select from branches b where b.org=events.org and b.id=events.branch and b.active)
);

create or replace function internal.editable(e events) returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from internal.me() p join branches b on b.id=e.branch where p.org=e.org and b.active and
 ((e.creator=p.id and p.role='member' and internal.member_of(e.branch)
 and e.visibility in ('Organization','Selected users') and e.status='Confirmed') or (e.visibility='Private' and e.creator=p.id and p.role<>'viewer') or (e.visibility<>'Private' and
 internal.right_at('event.update',e.org,e.branch) and internal.visible_candidate(e,p))))
$$;

create or replace function internal.event_rights() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin if auth.uid() is null or new.visibility='Private' then return new;end if;
 if new.priority<>'Normal' and (tg_op='INSERT' or new.priority<>old.priority) and not internal.right_at('event.mark_important',new.org,new.branch) then raise exception 'Priority permission required';end if;
 if tg_op='UPDATE' then
 if new.status='Cancelled' and old.status<>new.status and not internal.right_at('event.cancel',new.org,new.branch) then raise exception 'Cancellation permission required';end if;
 if new.archived<>old.archived and not (new.archived and old.creator=auth.uid() and old.visibility in ('Organization','Selected users') and internal.member_of(old.branch))
 and not internal.right_at('event.delete',new.org,new.branch) then raise exception 'Archive permission required';end if;
 if old.status in ('Draft','Forecast') and new.status='Confirmed' and not internal.right_at('event.publish',new.org,new.branch) then raise exception 'Publishing permission required';end if;
 end if;return new; end $$;

-- A staff assignment is direct, never a broadcast to a whole branch.
create policy staff_direct on tasks for insert to authenticated with check (
 creator=auth.uid() and org=(internal.me()).org and (internal.me()).role='member'
 and internal.member_of(branch) and assignee is not null and not personal
 and status='Pending' and priority='Normal' and event_id is null
 and exists(select from branches b where b.id=tasks.branch and b.org=tasks.org and b.active)
);
create or replace function internal.task_assignment() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.assignee is not null and (tg_op='INSERT' or new.assignee is distinct from old.assignee)
 and not exists(select from profiles p where p.org=new.org and p.id=new.assignee and p.active)
 then raise exception 'Choose an active recipient in this organization.';end if;
 if tg_op='UPDATE' and auth.uid() is not null and new.assignee is distinct from old.assignee
 and not (old.creator=auth.uid() and old.assignee is not null and new.assignee is not null and internal.member_of(old.branch))
 and not internal.right_at('task.assign',new.org,new.branch) then raise exception 'Assignment unavailable'; end if;
 return new;
end $$;
create trigger active_assignee before insert on tasks for each row execute function internal.task_assignment();

create or replace function public.edit_task(item uuid, expected_version integer, patch jsonb) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor profiles=internal.me(); prior tasks; proposed tasks;
begin
  select * into prior from tasks where id=item and org=actor.org for update;
  if prior.id is null or not coalesce(internal.task_visible(prior,actor),false)
    or actor.role='viewer' then raise exception 'Task unavailable'; end if;
  if not (prior.personal and prior.creator=actor.id) and not (
    prior.creator=actor.id and prior.assignee is not null and internal.member_of(prior.branch)
    and exists(select from branches where id=prior.branch and org=actor.org and active)
    and (patch-array['title','description','due','assignee'])='{}'::jsonb
    and (not patch?'assignee' or patch->>'assignee' is not null))
    and not internal.right_at('task.update',prior.org,prior.branch) then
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

create function internal.check_staff_event() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if new.visibility='Selected users' and (tg_op='INSERT' or new.audience is distinct from old.audience or new.visibility<>old.visibility)
 and exists(select from unnest(new.audience) u where not exists(select from profiles p where p.org=new.org and p.id=u and p.active))
 then raise exception 'Choose active viewers in this organization.';end if;
 if not new.archived and new.status='Confirmed' and
 (tg_op='INSERT' or new.reminders is distinct from old.reminders or new.starts<>old.starts)
 and exists(select from unnest(new.reminders) m where m between 0 and 525600 and new.starts-make_interval(mins=>m)<now())
 then raise exception 'Reminder is in the past. Disable it or choose a later time.';end if;
 return new;
end $$;
revoke all on function internal.check_staff_event() from public,anon,authenticated;
create trigger check_staff_event before insert or update on events for each row execute function internal.check_staff_event();

-- Filter before paging, using the same RLS as the event and notification reads.
create function public.event_unread() returns bigint language sql stable security invoker set search_path=pg_catalog,public,pg_temp as $$
 select count(*) from notifications n join events e on e.org=n.org and e.id=n.event_id
 where n.person=auth.uid() and n.due<=now() and n.state<>'Superseded' and n.read_at is null
$$;
create function public.read_event_page(items uuid[]) returns void language sql security definer set search_path=pg_catalog,public,pg_temp as $$
 update notifications n set read_at=now() from internal.me() p,events e
 where n.person=p.id and n.org=p.org and n.id=any(items[1:50]) and n.due<=now()
 and n.read_at is null and n.state<>'Superseded' and n.event_id=e.id and e.org=p.org and internal.visible(e,p)
$$;
revoke all on function public.event_unread(),public.read_event_page(uuid[]) from public,anon;
grant execute on function public.event_unread(),public.read_event_page(uuid[]) to authenticated;

create or replace function public.widget_agenda(device_token text) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles;zone text;items jsonb; today date;
begin select u.* into p from profiles u join internal.widget_access a on a.person=u.id join organizations o on o.id=u.org
 where u.active and o.active and a.expires>now() and a.fingerprint=sha256(convert_to(device_token,'UTF8'));
 if p.id is null then raise exception 'Device access expired';end if;select timezone into zone from organizations where id=p.org;
 today=(now() at time zone zone)::date;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.starts,q.id),'[]'::jsonb) into items from (
   select e.id,e.title,e.location,e.starts,e.ends,e.all_day,e.priority,b.color
   from events e join branches b on b.id=e.branch and b.org=e.org
   where e.org=p.org and e.ends>(today::timestamp at time zone zone)
   and e.starts<((today+2)::timestamp at time zone zone)
   and not e.archived and e.status not in ('Draft','Cancelled') and internal.visible(e,p)
 ) q;
 return jsonb_build_object('zone',zone,'today',today,'organization',(select name from organizations where id=p.org),
 'can_create',p.role<>'viewer','events',items);
end $$;
revoke all on function public.widget_agenda(text) from public,anon,authenticated;
grant execute on function public.widget_agenda(text) to service_role;
do $$
begin
  if to_regclass('storage.objects') is not null then
    alter policy read_calendar_widget_installer on storage.objects using (
      bucket_id='uems-widget-pilot' and name in ('uems-widget-pilot-1.1.apk','uems-widget-pilot-1.2.apk','uems-widget-2.2.apk')
      and (select (internal.me()).id) is not null);
  end if;
end $$;
