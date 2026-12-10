-- Cut over collaborative management writes to RPCs that compare the form's version.
alter function public.edit_branch(uuid,int,jsonb) security definer;
alter function public.edit_organization(uuid,int,jsonb) security definer;
revoke update(name,short_name,color,active,description,manager) on branches from authenticated;
revoke update(name,color,timezone,logo,default_reminders,retention_days,offline_minutes,default_visibility,cancelled_days,task_days,audit_days,device_days) on organizations from authenticated;
revoke execute on function public.manage_profile(uuid,text,boolean,text[],uuid[]),public.rename_profile(uuid,text),
 public.edit_member(uuid,text,text,boolean,text[],uuid[]),public.activate_organization(uuid,boolean) from public,anon,authenticated;
create function public.organization_directory() returns table(id uuid,name text,active boolean,version int) language sql stable security definer set search_path=public as $$
 select o.id,o.name,o.active,o.version from organizations o where (internal.me()).role='super' order by o.name
$$;
create function public.set_organization_active(item uuid,expected_version int,enabled boolean) returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me();
begin
 if p.role is distinct from 'super' or item=p.org then raise exception 'Organization unavailable';end if;
 update organizations set active=enabled where id=item and version=expected_version;
 if not found then raise exception 'Organization changed. Refresh the directory.';end if;
end $$;
revoke all on function public.organization_directory(),public.set_organization_active(uuid,int,boolean) from public,anon;
grant execute on function public.organization_directory(),public.set_organization_active(uuid,int,boolean) to authenticated;
alter table tasks add column personal boolean not null default false,
 add constraint personal_task_owner check(not personal or (assignee is not null and assignee=creator));
create or replace function internal.task_visible(t tasks,p profiles) returns boolean language sql stable security definer set search_path=public as $$
 select p.active and p.org=t.org and (p.id=t.creator or (not t.personal and
 (p.role in ('super','admin') or p.id=t.assignee or exists(select from memberships m where m.person=p.id and m.branch=t.branch and
 (t.assignee is null or p.role='editor' or 'task.update'=any(p.permissions) or internal.assigned_right(p,'task.update',t.branch))))))
$$;
alter policy task_new on tasks with check(creator=(internal.me()).id and org=(internal.me()).org and (
 (personal and assignee=creator and (internal.me()).role<>'viewer' and exists(select from branches b where b.id=tasks.branch and b.active)) or
 (not personal and internal.right_at('task.create',org,branch) and (assignee=creator or internal.right_at('task.assign',org,branch)))));
create or replace function public.edit_task(item uuid, expected_version integer, patch jsonb) returns void
language plpgsql security definer set search_path=public as $$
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
