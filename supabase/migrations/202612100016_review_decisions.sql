alter policy record_read on admin_records using(
 (creator=(internal.me()).id and internal.right_at('records.write',org)
  and (template_id is null or internal.right_at('reports.author',org))
  and (period_id is null or internal.right_at('planner.manage',org)))
 or (reviewer=(internal.me()).id and state<>'Draft' and internal.right_at('records.review',org)));
create function internal.guard_record_module() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
 if old.creator=auth.uid() and
 ((old.template_id is not null and not internal.right_at('reports.author',old.org)) or
  (old.period_id is not null and not internal.right_at('planner.manage',old.org))) then
  raise exception 'Record module permission required';
 end if;
 if old.period_id is not null then
  perform 1 from annual_periods where id=old.period_id and not archived for share;
  if not found then raise exception 'Reopen the period before editing this record';end if;
 end if;
 return new;
end $$;
create trigger guard_record_module before update on admin_records for each row execute function internal.guard_record_module();
create table record_decisions (
 org uuid not null,record_id uuid not null,reviewed_version int not null,actor uuid not null,
 decision text not null check(decision in ('Approved','Returned')),remarks text not null check(length(remarks)<=2000),
 decided_at timestamptz not null default now(),primary key(record_id,reviewed_version),
 foreign key(org,record_id) references admin_records(org,id),foreign key(org,actor) references profiles(org,id)
);
alter table record_decisions enable row level security;
revoke all on record_decisions from public,anon,authenticated;
grant select on record_decisions to authenticated;
create policy decision_read on record_decisions for select using(exists(select from admin_records r where r.id=record_id));
create function internal.capture_review() returns trigger language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if old.state='Review' and new.state in ('Published','Draft') then
  insert into record_decisions(org,record_id,reviewed_version,actor,decision,remarks)
  values(old.org,old.id,old.version,auth.uid(),case new.state when 'Published' then 'Approved' else 'Returned' end,
  coalesce(current_setting('uems.review_remarks',true),''));
 end if;
 return null;
end $$;
create trigger capture_review after update on admin_records for each row execute function internal.capture_review();
create function public.decide_record(item uuid,expected_version int,approve boolean,remarks text) returns void
language plpgsql security invoker set search_path=pg_catalog,public,pg_temp as $$
begin
 if approve is null or remarks is null or length(remarks)>2000 then raise exception 'Invalid review decision';end if;
 perform set_config('uems.review_remarks',remarks,true);
 perform public.change_admin_record(item,expected_version,case when approve then 'Approve' else 'Return' end);
 perform set_config('uems.review_remarks','',true);
end $$;
revoke all on function public.decide_record(uuid,int,boolean,text) from public,anon;
grant execute on function public.decide_record(uuid,int,boolean,text) to authenticated;
