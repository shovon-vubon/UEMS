-- Annual planning extends the existing record. Calendar rows remain independently owned.
insert into app_permissions values ('planner.manage');
insert into app_roles(code,label,branch_required) values ('planner','Annual planner',false);
insert into app_role_permissions values ('planner','planner.manage'),('planner','records.write'),
 ('admin','planner.manage'),('super','planner.manage');

create table annual_periods (
 id uuid primary key default gen_random_uuid(),
 org uuid not null references organizations,
 name text not null check(length(trim(name)) between 1 and 100),
 starts date not null, ends date not null, archived boolean not null default false,
 version integer not null default 1,
 unique(org,id), unique(org,name),
 check(isfinite(starts) and isfinite(ends) and ends between starts and starts+370)
);
alter table annual_periods enable row level security;
revoke all on annual_periods from public,anon,authenticated;
grant select on annual_periods to authenticated;
create policy period_read on annual_periods for select using(internal.right_at('planner.manage',org));
create trigger period_audit after insert or update on annual_periods for each row execute function internal.audit_change();
create trigger period_touch after insert or update on annual_periods for each row execute function internal.touch();

alter table admin_records
 add column period_id uuid,
 add column planned_from date,
 add column planned_until date,
 add column estimated boolean not null default false,
 add column planning_branch uuid,
 add foreign key(org,period_id) references annual_periods(org,id),
 add foreign key(org,planning_branch) references branches(org,id),
 add check ((period_id is null and planned_from is null and planned_until is null and planning_branch is null and not estimated)
 or (period_id is not null and planned_from is not null and planned_until is not null and planned_until>=planned_from));
create index record_period_range on admin_records(org,period_id,planned_from,id) where period_id is not null;

create function public.create_annual_period(label text,first_day date,last_day date) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); result uuid;
begin
 if not internal.right_at('planner.manage',p.org) then raise exception 'Planner permission required';end if;
 insert into annual_periods(org,name,starts,ends) values(p.org,trim(label),first_day,last_day) returning id into result;
 return result;
end $$;
create function public.archive_annual_period(item uuid,expected_version int,archiving boolean) returns void
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update annual_periods set archived=archiving,version=version+1 where id=item and version=expected_version
 and archived<>archiving and internal.right_at('planner.manage',org);
 if not found then raise exception 'Period unavailable or changed';end if;
end $$;
create function public.plan_admin_record(item uuid,expected_version int,period uuid,first_day date,last_day date,
 approximate boolean,branch_id uuid) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor profiles=internal.me(); annual annual_periods; rec admin_records;
begin
 if not internal.right_at('planner.manage',actor.org) or not internal.right_at('records.write',actor.org)
 then raise exception 'Planner permission required';end if;
 select * into annual from annual_periods where id=period and org=actor.org and not archived for share;
 select * into rec from admin_records where id=item and org=actor.org and creator=actor.id and state='Draft' for update;
 if rec.id is null or annual.id is null or rec.version is distinct from expected_version then raise exception 'Draft or period unavailable or changed';end if;
 if rec.period_id is not null then
  perform 1 from annual_periods where id=rec.period_id and not archived for share;
  if not found then raise exception 'Original period is archived';end if;
 end if;
 if first_day is null or last_day is null or first_day<annual.starts or last_day>annual.ends or first_day>last_day
 then raise exception 'Dates must fall within the selected period';end if;
 if branch_id is not null and not exists(select from branches b where b.id=branch_id and b.org=actor.org and b.active
 and (internal.admin(actor.org) or internal.member_of(b.id))) then raise exception 'Branch unavailable';end if;
 update admin_records set period_id=period,planned_from=first_day,planned_until=last_day,estimated=approximate,
 planning_branch=branch_id,version=version+1,updated_at=now() where id=item;
end $$;
create function internal.planning_snapshot() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
 select new.snapshot || jsonb_build_object('period_id',r.period_id,'planned_from',r.planned_from,'planned_until',r.planned_until,
 'estimated',r.estimated,'planning_branch',r.planning_branch) into new.snapshot from admin_records r where r.id=new.parent_id;
 return new;
end $$;
create trigger planning_snapshot before insert on admin_records_history for each row execute function internal.planning_snapshot();
revoke all on function public.create_annual_period(text,date,date),public.archive_annual_period(uuid,int,boolean),
 public.plan_admin_record(uuid,int,uuid,date,date,boolean,uuid) from public,anon;
grant execute on function public.create_annual_period(text,date,date),public.archive_annual_period(uuid,int,boolean),
 public.plan_admin_record(uuid,int,uuid,date,date,boolean,uuid) to authenticated;
