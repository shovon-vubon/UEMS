create function public.widget_month(device_token text, month_offset integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare
  actor profiles;
  zone_name text;
  month_start date;
  month_end date;
  grid_start date;
  grid_end date;
  days jsonb;
begin
  select p.* into actor from internal.widget_access a
    join profiles p on p.id=a.person join organizations o on o.id=p.org
    where a.fingerprint=sha256(convert_to(device_token,'UTF8')) and a.expires>now() and p.active and o.active;
  if actor.id is null then raise exception 'Device access expired'; end if;
  if month_offset is null or month_offset not between -1200 and 1200 then raise exception 'Invalid month'; end if;
  select timezone into zone_name from organizations where id=actor.org;
  month_start := (date_trunc('month', now() at time zone zone_name) + make_interval(months=>month_offset))::date;
  month_end := (month_start + interval '1 month')::date;

  grid_start := month_start - extract(dow from month_start)::int;
  grid_end := month_end + ((7-extract(dow from month_end)::int)%7);

  with visible as materialized (
    select e.id,e.title,e.starts,e.ends,e.all_day,b.color
    from events e join branches b on b.id=e.branch and b.org=e.org
    where e.org=actor.org and not e.archived and e.status not in ('Draft','Cancelled')
      and e.ends > (grid_start::timestamp at time zone zone_name)
      and e.starts < (grid_end::timestamp at time zone zone_name) and internal.visible(e,actor)
  ), ranked as (
    select grid_start+i as day,v.*,
      row_number() over(partition by i order by v.all_day desc,v.starts,v.id) as position
    from generate_series(0,grid_end-grid_start-1) i join visible v
      on v.starts < ((grid_start+i+1)::timestamp at time zone zone_name)
      and v.ends > ((grid_start+i)::timestamp at time zone zone_name)
  ), grouped as (
    select day,count(*) as total,jsonb_agg(jsonb_build_object('title',title,'id',id,'color',color)
      order by position) filter(where position<=2) as items from ranked group by day
  )
  select coalesce(jsonb_object_agg(day::text,jsonb_build_object('count',total,'items',items)), '{}'::jsonb)
    into days from grouped;
  return jsonb_build_object('month',month_start,'today',(now() at time zone zone_name)::date,
    'can_create',actor.role <> 'viewer','days',days);
end $$;
revoke all on function public.widget_month(text,integer) from public,anon,authenticated;
grant execute on function public.widget_month(text,integer) to service_role;

do $$
begin
  if to_regclass('storage.objects') is not null then
    alter policy read_calendar_widget_installer on storage.objects using (
      bucket_id='uems-widget-pilot' and name in ('uems-widget-pilot-1.1.apk','uems-widget-pilot-1.2.apk')
      and (select (internal.me()).id) is not null);
  end if;
end $$;
