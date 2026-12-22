alter table public.organizations
  add column daily_format text check (length(daily_format) <= 4000 and
    cardinality(string_to_array(daily_format, '{events}')) = 2),
  add column daily_event_format text check (length(daily_event_format) <= 500 and
    strpos(daily_event_format, '{title}') > 0);

create or replace function public.edit_organization(item uuid, expected_version int, patch jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o organizations;
begin
  select * into o from organizations where id=item;
  if o.id is null or not internal.admin(item) then raise exception 'Organization unavailable'; end if;
  if jsonb_typeof(patch) is distinct from 'object' or
    patch-array['name','timezone','color','logo','default_visibility','offline_minutes','retention_days',
                'default_reminders','cancelled_days','task_days','audit_days','device_days','event_months',
                'daily_format','daily_event_format']<>'{}'
    then raise exception 'Invalid organization fields'; end if;
  o=jsonb_populate_record(o,patch);
  update organizations set daily_format=o.daily_format, daily_event_format=o.daily_event_format,
    name=o.name, timezone=o.timezone, color=o.color, logo=o.logo,
    default_visibility=o.default_visibility, offline_minutes=o.offline_minutes, event_months=o.event_months,
    cancelled_days=o.cancelled_days, task_days=o.task_days, audit_days=o.audit_days,
    device_days=o.device_days, retention_days=o.retention_days, default_reminders=o.default_reminders
    where id=item and version=expected_version;
  if not found then raise exception 'Organization changed. Reopen its latest version.'; end if;
end $$;

