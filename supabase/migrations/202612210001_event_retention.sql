-- The archive is a projection. Never repurpose events.archived (manual removal).
alter table public.organizations
  add column event_months integer not null default 12 check (event_months between 1 and 12),
  alter column cancelled_days set default 90;
-- Preserve custom policies. No events are deleted by this migration.
update public.organizations set cancelled_days=90 where cancelled_days=365;

create or replace function public.edit_organization(item uuid, expected_version int, patch jsonb)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o organizations;
begin
  select * into o from organizations where id=item;
  if o.id is null or not internal.admin(item) then raise exception 'Organization unavailable'; end if;
  if jsonb_typeof(patch) is distinct from 'object' or
    patch-array['name','timezone','color','logo','default_visibility','offline_minutes','retention_days',
                'default_reminders','cancelled_days','task_days','audit_days','device_days','event_months']<>'{}'
    then raise exception 'Invalid organization fields'; end if;
  o=jsonb_populate_record(o,patch);
  update organizations set name=o.name, timezone=o.timezone, color=o.color, logo=o.logo,
    default_visibility=o.default_visibility, offline_minutes=o.offline_minutes, event_months=o.event_months,
    cancelled_days=o.cancelled_days, task_days=o.task_days, audit_days=o.audit_days,
    device_days=o.device_days, retention_days=o.retention_days, default_reminders=o.default_reminders
    where id=item and version=expected_version;
  if not found then raise exception 'Organization changed. Reopen its latest version.'; end if;
end $$;

create table public.event_retention_reviews (
  org uuid not null, event_id uuid not null, reviewer uuid not null, event_version int not null,
  exported_at timestamptz not null default now(), approved_at timestamptz,
  primary key(org,event_id,reviewer),
  foreign key(org,event_id) references public.events(org,id) on delete cascade,
  foreign key(org,reviewer) references public.profiles(org,id) on delete cascade
);
alter table public.event_retention_reviews enable row level security;
revoke all on public.event_retention_reviews from public,anon,authenticated;
grant select on public.event_retention_reviews to authenticated;
create policy review_admin on public.event_retention_reviews for select using (
  internal.admin(org) and exists(select from public.events e where e.id=event_id and e.org=event_retention_reviews.org)
);
create index event_archive_order on public.events(org,ends,id) where status<>'Cancelled';

create function internal.review_date(finish timestamptz, zone text, months int)
returns timestamptz language sql stable strict set search_path=pg_catalog,pg_temp as $$
  select ((finish at time zone zone) + make_interval(months=>months)) at time zone zone
$$;

create view public.event_archive with (security_invoker=true) as
select e.org,e.id,e.title,e.starts,e.ends,e.version,e.archived,e.status,e.branch,
  internal.review_date(e.ends,o.timezone,o.event_months) as eligible_at,
  exists(select from public.event_retention_reviews r where r.org=e.org and r.event_id=e.id
    and r.event_version=e.version and r.approved_at is not null) as approved
from public.events e join public.organizations o on o.id=e.org
where internal.admin(e.org) and e.status<>'Cancelled' and e.ends<=now();
revoke all on public.event_archive from public,anon,authenticated;
grant select on public.event_archive to authenticated;

-- An export records only metadata. Reopening or editing an event invalidates old approvals by version.
create function public.export_past_event(item uuid,expected_version int)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); e events;
begin
  if not internal.admin(p.org) then raise exception 'Administrator required.'; end if;
  select * into e from events where org=p.org and id=item and version=expected_version
    and ends<=now() and status<>'Cancelled' and internal.visible(events,p) for share;
  if not found then raise exception 'Event unavailable or changed. Refresh the archive.'; end if;
  insert into event_retention_reviews(org,event_id,reviewer,event_version) values(p.org,e.id,p.id,e.version)
    on conflict(org,event_id,reviewer) do update set exported_at=now(),event_version=excluded.event_version,
      approved_at=case when event_retention_reviews.event_version=excluded.event_version
        then event_retention_reviews.approved_at end;
  insert into audit_logs(org,actor,action,entity,record_id) values(p.org,p.id,'EXPORT','events',e.id::text);
  return to_jsonb(e);
end $$;

create function public.approve_event_deletion(item uuid,expected_version int)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me();
begin
  if not internal.admin(p.org) then raise exception 'Administrator required.'; end if;
  perform 1 from events e join organizations o on o.id=e.org
    where e.org=p.org and e.id=item and e.version=expected_version and internal.visible(e,p)
      and e.status<>'Cancelled' and internal.review_date(e.ends,o.timezone,o.event_months)<=now()
    for update of e;
  if not found then raise exception 'Event changed or not yet eligible for deletion.'; end if;
  if exists(select from tasks where org=p.org and event_id=item) then
    raise exception 'A linked task prevents deletion.'; end if;
  update event_retention_reviews set approved_at=now()
    where org=p.org and event_id=item and reviewer=p.id and event_version=expected_version
      and approved_at is null and exported_at>=now()-interval '1 day';
  if not found then raise exception 'Export this version before approval.'; end if;
  insert into audit_logs(org,actor,action,entity,record_id) values(p.org,p.id,'APPROVE DELETE','events',item::text);
end $$;
revoke all on function public.export_past_event(uuid,int),public.approve_event_deletion(uuid,int) from public,anon;
grant execute on function public.export_past_event(uuid,int),public.approve_event_deletion(uuid,int) to authenticated;

alter function public.clean_retained_data() rename to clean_pre_archive_data;
revoke all on function public.clean_pre_archive_data() from public,anon,authenticated,service_role;
create function public.clean_retained_data() returns void language plpgsql security definer
set search_path=pg_catalog,public,pg_temp as $$
begin
  perform public.clean_pre_archive_data();
  with removed as (
    delete from events e using organizations o,event_retention_reviews r,profiles p
    where e.org=o.id and o.active and e.org=r.org and e.id=r.event_id and e.version=r.event_version
      and r.approved_at is not null and p.org=r.org and p.id=r.reviewer and p.active
      and p.role in ('admin','super') and internal.visible(e,p) and e.status<>'Cancelled'
      and internal.review_date(e.ends,o.timezone,o.event_months)<=now()
      and not exists(select from tasks t where t.org=e.org and t.event_id=e.id)
    returning e.org,e.id,r.reviewer
  )
  insert into audit_logs(org,actor,action,entity,record_id)
    select org,reviewer,'DELETE','events',id::text from removed;
end $$;
revoke all on function public.clean_retained_data() from public,anon,authenticated;
grant execute on function public.clean_retained_data() to service_role;
