-- Roll out with an enrolled recovery administrator before enabling this per tenant.
alter table public.organizations add column privileged_mfa_required boolean not null default false;

create function public.privileged_mfa_required() returns boolean
language sql stable security definer set search_path=public as $$
  select exists(select from profiles p join organizations o on o.id=p.org
    where p.id=auth.uid() and p.active and o.active and o.privileged_mfa_required
    and (p.role in ('admin','super') or
      (p.role <> 'viewer' and p.permissions && array['user.manage','branch.manage'])))
$$;
revoke all on function public.privileged_mfa_required() from public,anon;
grant execute on function public.privileged_mfa_required() to authenticated;

create or replace function internal.me() returns profiles
language plpgsql stable security definer set search_path=public as $$
declare actor profiles;
begin
  select p.* into actor from profiles p join organizations o on o.id=p.org
    where p.id=auth.uid() and p.active and o.active and internal.session_verified();
  if public.privileged_mfa_required() and auth.jwt()->>'aal' is distinct from 'aal2' then return null; end if;
  if actor.role='viewer' then
    actor.permissions=array(select r from unnest(actor.permissions) r where r in ('audit.view','report.view','report.export'));
  end if;
  return actor;
end $$;

-- Protect future assignments without changing historical profile data.
create function internal.viewer_rights() returns trigger language plpgsql set search_path=public as $$
begin
  if new.role='viewer' and not (new.permissions <@ array['audit.view','report.view','report.export']) then
    raise exception 'Viewers can only receive read permissions';
  end if;
  return new;
end $$;
create trigger viewer_rights before insert or update of role,permissions on profiles
for each row execute function internal.viewer_rights();

alter table tasks add column version integer not null default 1;
create function internal.task_version() returns trigger language plpgsql set search_path=public as $$
begin
  new.version=case when tg_op='INSERT' then 1 else old.version+1 end;
  return new;
end $$;
create trigger task_version before insert or update on tasks for each row execute function internal.task_version();

revoke update(title,description,assignee,due,priority,status,starts,reminder_minutes,event_id) on tasks from authenticated;
drop function public.set_task_status(uuid,text);
create function public.edit_task(item uuid, expected_version integer, patch jsonb) returns void
language plpgsql security definer set search_path=public as $$
declare actor profiles=internal.me(); prior tasks; proposed tasks;
begin
  select * into prior from tasks where id=item and org=actor.org for update;
  if prior.id is null or not coalesce(internal.task_visible(prior,actor),false)
    or actor.role='viewer' then raise exception 'Task unavailable'; end if;
  if not internal.right_at('task.update',prior.org,prior.branch) then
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
revoke all on function public.edit_task(uuid,integer,jsonb) from public,anon;
grant execute on function public.edit_task(uuid,integer,jsonb) to authenticated;
