-- Existing installations can inventory legacy rows before validating these constraints.
alter table public.events add constraint event_finite_schedule
  check (isfinite(starts) and isfinite(ends)) not valid;
alter table public.tasks add constraint task_finite_schedule
  check (isfinite(due) and (starts is null or isfinite(starts))) not valid;
alter table public.push_devices add constraint push_key_shape
  check (p256dh ~ '^B[A-Za-z0-9_-]{86}$' and auth ~ '^[A-Za-z0-9_-]{22}$') not valid;

create function internal.task_link_visible() returns trigger language plpgsql set search_path=public as $$
begin
  if new.event_id is null or auth.uid() is null then return new; end if;
  if tg_op='UPDATE' and new.event_id is not distinct from old.event_id then return new; end if;
  if not exists(select from events e where e.id=new.event_id and e.org=new.org
    and internal.visible(e,internal.me())) then raise exception 'Linked event unavailable'; end if;
  return new;
end $$;
create trigger task_link_visible before insert or update of event_id on tasks
for each row execute function internal.task_link_visible();
