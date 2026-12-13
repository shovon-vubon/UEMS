-- Keep calendar RLS in effect for the caller, including private appointments.
create function public.staff_brief_commitments(anchor_date date, period_kind text)
returns jsonb language plpgsql stable security invoker
set search_path=pg_catalog,public,pg_temp as $$
declare
  actor profiles := internal.me();
  zone text;
  first_day date;
  next_day date;
  commitments jsonb;
begin
  if actor.role is null or actor.role not in ('super','admin') or
     internal.right_at('report.export',actor.org) is not true then
    raise insufficient_privilege using message='Administrator export access required';
  end if;
  if anchor_date is null or period_kind is null or period_kind not in ('day','week','month','year') then
    raise exception 'Choose a reporting period and date';
  end if;
  select timezone into strict zone from organizations where id=actor.org;
  first_day := date_trunc(period_kind,anchor_date::timestamp)::date;
  next_day := first_day + case period_kind when 'day' then interval '1 day'
    when 'week' then interval '1 week' when 'month' then interval '1 month' else interval '1 year' end;
  select coalesce(jsonb_agg(jsonb_build_object('title',title,'starts',starts,'ends',ends,
    'all_day',all_day,'status',status) order by starts,id),'[]') into commitments
    from events where org=actor.org and not archived and
    starts < (next_day::timestamp at time zone zone) and ends > (first_day::timestamp at time zone zone);
  return jsonb_build_object('events',commitments,'zone',zone,'first',first_day,'last',next_day-1);
end $$;
revoke all on function public.staff_brief_commitments(date,text) from public,anon;
grant execute on function public.staff_brief_commitments(date,text) to authenticated;
