create table event_series (
 org uuid not null references organizations,id uuid not null default gen_random_uuid(),creator uuid,zone text not null,
 frequency text not null check(frequency in ('Legacy','Daily','Weekly','Monthly','Yearly')),
 step int not null default 1 check(step between 1 and 52),weekdays int[] not null default '{}',
 maximum int check(maximum between 1 and 104),until_day date,
 primary key(org,id),foreign key(org,creator) references profiles(org,id)
);
insert into event_series(org,id,creator,zone,frequency)
 select e.org,e.series_id,case when count(distinct e.creator)=1 then min(e.creator::text)::uuid end,o.timezone,'Legacy'
 from events e join organizations o on o.id=e.org where e.series_id is not null group by e.org,e.series_id,o.timezone;
create table series_occurrences (
 org uuid not null,series_id uuid not null,event_id uuid primary key,original_start timestamptz not null,
 foreign key(org,series_id) references event_series(org,id),foreign key(org,event_id) references events(org,id) on delete cascade
);
insert into series_occurrences select org,series_id,id,starts from events where series_id is not null;
create index occurrence_order on series_occurrences(org,series_id,original_start,event_id);
alter table event_series enable row level security;
alter table series_occurrences enable row level security;
revoke all on event_series,series_occurrences from public,anon,authenticated;
grant select on event_series,series_occurrences to authenticated;
create policy series_creator on event_series for select using(org=(internal.me()).org and creator=(internal.me()).id);
create policy occurrence_read on series_occurrences for select using(exists(select from events where id=event_id));

-- Older clients still submit finite occurrence lists. Keep metadata attached to their first insert.
create function internal.link_occurrence() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.series_id is null then return null; end if;
 insert into event_series(org,id,creator,zone,frequency) select new.org,new.series_id,new.creator,timezone,'Legacy' from organizations where id=new.org on conflict do nothing;
 if not exists(select from event_series where org=new.org and id=new.series_id and creator=new.creator) then raise exception 'Series unavailable';end if;
 insert into series_occurrences values(new.org,new.series_id,new.id,new.starts);
 return null;
end $$;
create trigger series_link after insert on events for each row execute function internal.link_occurrence();

-- Invoker event inserts keep all ordinary insert policies, triggers and reminder scheduling.
grant insert(org,id,creator,zone,frequency,step,weekdays,maximum,until_day) on event_series to authenticated;
create policy create_series on event_series for insert with check(org=(internal.me()).org and creator=(internal.me()).id and (internal.me()).role<>'viewer');
create function public.create_event_series(patch jsonb,frequency_name text,step_size int,days int[],max_count int,last_day date)
 returns uuid language plpgsql security invoker set search_path=public as $$
declare p profiles=internal.me(); e events; zone_name text; series uuid=gen_random_uuid(); seed timestamp; finish timestamp;
 cursor_day date; first_day date; horizon date; month_gap int; since_start int; hits int=0; at_start timestamptz; at_end timestamptz; matches boolean;
begin
 if p.id is null or frequency_name not in ('Daily','Weekly','Monthly','Yearly') or frequency_name is null
 or step_size is null or step_size not between 1 and 52 or max_count is null or max_count not between 1 and 104
 or days is null or cardinality(days)>7 or exists(select from unnest(days)d where d is null or d not between 1 and 7)
 then raise exception 'Invalid recurrence settings'; end if;
 e=jsonb_populate_record(null::events,patch); select timezone into zone_name from organizations where id=p.org;
 seed=e.starts at time zone zone_name; finish=e.ends at time zone zone_name; first_day=seed::date;
 if not coalesce(isfinite(e.starts) and isfinite(e.ends) and e.ends>e.starts,false) or (last_day is not null and last_day<first_day)
 or (cardinality(days)>0 and (frequency_name<>'Weekly' or not(extract(isodow from seed)::int=any(days))))
 then raise exception 'Check the series dates and selected weekdays';end if;
 horizon=(first_day+interval '20 years')::date;
 if last_day>horizon then raise exception 'Series must end within twenty years';end if;
 insert into event_series(org,id,creator,zone,frequency,step,weekdays,maximum,until_day)
 values(p.org,series,p.id,zone_name,frequency_name,step_size,days,max_count,last_day);
 cursor_day=first_day;
 while cursor_day<=least(horizon,coalesce(last_day,horizon)) and hits<max_count loop
 since_start=cursor_day-first_day;
 month_gap=(extract(year from cursor_day)-extract(year from first_day))*12+extract(month from cursor_day)-extract(month from first_day);
 matches=case frequency_name when 'Daily' then since_start%step_size=0
 when 'Weekly' then ((since_start+extract(isodow from first_day)::int-1)/7)%step_size=0 and
 extract(isodow from cursor_day)::int=any(case when cardinality(days)=0 then array[extract(isodow from first_day)::int] else days end)
 when 'Monthly' then month_gap%step_size=0 and extract(day from cursor_day)=extract(day from first_day)
 else month_gap%(12*step_size)=0 and extract(day from cursor_day)=extract(day from first_day) end;
 if matches then
 at_start=case when since_start=0 then e.starts else (seed+since_start*interval '1 day') at time zone zone_name end;
 at_end=case when since_start=0 then e.ends else (finish+since_start*interval '1 day') at time zone zone_name end;
 if at_start at time zone zone_name=seed+since_start*interval '1 day' and at_end>at_start then
 insert into events(org,branch,title,description,location,starts,ends,all_day,priority,status,visibility,audience,selected_branches,participants,reminders,offline_allowed,series_id)
 values(p.org,e.branch,e.title,coalesce(e.description,''),coalesce(e.location,''),at_start,at_end,coalesce(e.all_day,false),coalesce(e.priority,'Normal'),coalesce(e.status,'Confirmed'),coalesce(e.visibility,'Branch'),
 coalesce(e.audience,'{}'),coalesce(e.selected_branches,'{}'),coalesce(e.participants,'{}'),coalesce(e.reminders,'{}'),coalesce(e.offline_allowed,false),series);
 hits=hits+1; end if;
 end if;
 cursor_day=cursor_day+1;
 end loop;
 if hits=0 or (last_day is null and hits<max_count) then raise exception 'Choose fewer occurrences or a shorter interval';end if;
 return series;
end $$;

create function public.series_versions(item uuid,scope_name text) returns jsonb language plpgsql stable security definer set search_path=public as $$
declare anchor series_occurrences; versions jsonb; eligible boolean; p profiles=internal.me();
begin
 select so.* into anchor from series_occurrences so join events e on e.id=so.event_id where e.id=item and e.creator=p.id and internal.editable(e);
 if anchor.event_id is null or scope_name not in ('Future','Series') then return null; end if;
 select bool_and(e.creator=p.id and internal.editable(e)),jsonb_object_agg(e.id,e.version) into eligible,versions
 from series_occurrences so join events e on e.id=so.event_id where so.org=anchor.org and so.series_id=anchor.series_id
 and (scope_name='Series' or so.original_start>=anchor.original_start);
 if eligible then return versions; end if; return null;
end $$;
create function public.edit_event_series(item uuid,scope_name text,expected_versions jsonb,patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare versions jsonb; entry record; anchor events; e events; changes jsonb; zone_name text; field text;
begin
 select * into anchor from events where id=item and creator=(internal.me()).id;
 if anchor.id is null or not internal.editable(anchor) then raise exception 'Series unavailable';end if;
 -- This lock conflicts with the FK lock on new occurrence inserts.
 select zone into zone_name from event_series where org=anchor.org and id=anchor.series_id for update;
 versions=public.series_versions(item,scope_name);
 if versions is null or versions is distinct from expected_versions then raise exception 'Series changed or access unavailable. Reopen the series.';end if;
 for entry in select * from jsonb_each_text(versions) order by key loop
 select * into e from events where id=entry.key::uuid;
 changes=patch;
 foreach field in array array['starts','ends'] loop
 if patch ? field then changes=jsonb_set(changes,array[field],to_jsonb((((to_jsonb(e)->>field)::timestamptz at time zone zone_name)+
 (((patch->>field)::timestamptz at time zone zone_name)-((to_jsonb(anchor)->>field)::timestamptz at time zone zone_name))) at time zone zone_name));end if;
 end loop;
 perform public.edit_event(e.id,entry.value::int,changes);
 end loop;
end $$;
revoke all on function public.create_event_series(jsonb,text,int,int[],int,date),public.series_versions(uuid,text),public.edit_event_series(uuid,text,jsonb,jsonb) from public,anon;
grant execute on function public.create_event_series(jsonb,text,int,int[],int,date),public.series_versions(uuid,text),public.edit_event_series(uuid,text,jsonb,jsonb) to authenticated;
