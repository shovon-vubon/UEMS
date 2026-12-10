create table record_categories (
 id uuid primary key default gen_random_uuid(),org uuid not null references organizations,name text not null check(length(trim(name)) between 1 and 100),
 requires_review boolean not null default false,unique(org,id),unique(org,name)
);
create table admin_records (
 id uuid primary key default gen_random_uuid(),org uuid not null references organizations,category uuid not null,
 creator uuid not null default auth.uid(),reviewer uuid,requires_review boolean not null,
 title text not null check(length(trim(title)) between 1 and 180),body text not null default '' check(length(body)<=16000),
 state text not null default 'Draft' check(state in ('Draft','Review','Published','Archived')),
 version integer not null default 1,updated_at timestamptz not null default now(),
 unique(org,id),foreign key(org,category) references record_categories(org,id),
 foreign key(org,creator) references profiles(org,id),foreign key(org,reviewer) references profiles(org,id),
 check(creator is distinct from reviewer),check(requires_review=(reviewer is not null))
);
create index admin_record_page on admin_records(org,updated_at desc,id);
alter table record_categories enable row level security;
alter table admin_records enable row level security;
revoke all on record_categories,admin_records from public,anon,authenticated;
grant select on record_categories,admin_records to authenticated;
grant insert(org,name,requires_review) on record_categories to authenticated;
create policy category_read on record_categories for select using(internal.right_at('records.write',org) or internal.right_at('records.review',org));
create policy category_create on record_categories for insert with check(internal.admin(org));
create policy record_read on admin_records for select using((creator=(internal.me()).id and internal.right_at('records.write',org))
 or (reviewer=(internal.me()).id and state<>'Draft' and internal.right_at('records.review',org)));
create function public.create_admin_record(category_id uuid,heading text,content text,review_person uuid) returns uuid language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); c record_categories; new_id uuid; r profiles;
begin
 select * into c from record_categories where id=category_id and org=p.org;
 if c.id is null or not internal.right_at('records.write',p.org) then raise exception 'Record creation unavailable'; end if;
 if c.requires_review then
 select * into r from profiles where id=review_person and org=p.org and active and id<>p.id;
 if r.id is null or not(r.role in ('super','admin') or internal.assigned_right(r,'records.review',null)) then raise exception 'Choose an authorized independent reviewer';end if;
 elsif review_person is not null then raise exception 'This category has no reviewer'; end if;
 insert into admin_records(org,category,creator,reviewer,requires_review,title,body)
 values(p.org,c.id,p.id,review_person,c.requires_review,trim(heading),content) returning id into new_id;
 return new_id;
end $$;
create function public.change_admin_record(item uuid,expected_version integer,action_name text,heading text default null,content text default null)
 returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me(); r admin_records; destination text;
begin
 select * into r from admin_records where id=item and org=p.org for update;
 if r.id is null then raise exception 'Record unavailable';end if;
 if r.creator=p.id and internal.right_at('records.write',r.org) then
 destination=case when r.state='Draft' and action_name='Save' then 'Draft'
 when r.state='Draft' and action_name='Submit' and r.requires_review then 'Review'
 when r.state='Draft' and action_name='Publish' and not r.requires_review then 'Published'
 when r.state='Published' and action_name='Archive' then 'Archived'
 when r.state='Archived' and action_name='Restore' then 'Draft' end;
 elsif r.reviewer=p.id and internal.right_at('records.review',r.org) and r.state='Review' then
 destination=case action_name when 'Approve' then 'Published' when 'Return' then 'Draft' end;
 end if;
 if destination is null then raise exception 'Record action unavailable'; end if;
 if expected_version is distinct from r.version then raise exception 'Record changed. Reopen its latest version.';end if;
 if action_name<>'Save' and (heading is not null or content is not null) then raise exception 'Save changes before changing state';end if;
 update admin_records set state=destination,version=version+1,updated_at=now(),
 title=case when action_name='Save' then trim(heading) else title end,
 body=case when action_name='Save' then content else body end where id=item;
end $$;
revoke all on function public.create_admin_record(uuid,text,text,uuid),public.change_admin_record(uuid,int,text,text,text) from public,anon;
grant execute on function public.create_admin_record(uuid,text,text,uuid),public.change_admin_record(uuid,int,text,text,text) to authenticated;
create trigger record_audit after insert or update on admin_records for each row execute function internal.audit_change();
create trigger category_audit after insert on record_categories for each row execute function internal.audit_change();
create trigger record_touch after insert or update on admin_records for each row execute function internal.touch();
create trigger category_touch after insert on record_categories for each row execute function internal.touch();

-- Each history has a real tenant-bound parent. Access is narrower than current-record access.
do $$ declare parent text; history text; begin
 foreach parent in array array['events','tasks','admin_records'] loop
 history=parent||'_history';
 execute format('create table %I(org uuid not null,parent_id uuid not null,version int not null,actor uuid,observed_at timestamptz not null default now(),snapshot jsonb not null,primary key(parent_id,version),foreign key(org,parent_id) references %I(org,id) on delete cascade)',history,parent);
 execute format('alter table %I enable row level security',history);
 execute format('revoke all on %I from public,anon,authenticated',history);
 execute format('grant select on %I to authenticated',history);
 execute format('create policy creator_history on %I for select using(exists(select from %I p where p.id=parent_id and p.creator=(internal.me()).id))',history,parent);
 end loop;
end $$;
create function internal.record_snapshot(source text,row_data jsonb) returns jsonb language sql immutable set search_path=public as $$
 select jsonb_object_agg(key,value) from jsonb_each(row_data)
 where key=any(case source when 'events' then array['title','description','location','starts','ends','visibility','status','archived','branch','priority','owner']
 when 'tasks' then array['title','description','due','status','assignee','priority','branch']
 else array['title','body','state','category','reviewer'] end)
$$;
create function internal.save_history() returns trigger language plpgsql security definer set search_path=public as $$
declare data jsonb=to_jsonb(new);
begin
 if tg_table_name='events' then data=data||jsonb_build_object('owner',coalesce((select person from event_responsibilities where event_id=new.id),new.creator));end if;
 execute format('insert into %I(org,parent_id,version,actor,snapshot) values($1,$2,$3,$4,$5)',tg_table_name||'_history')
 using new.org,new.id,new.version,auth.uid(),internal.record_snapshot(tg_table_name,data);
 return null;
end $$;
do $$ declare parent text; begin foreach parent in array array['events','tasks','admin_records'] loop
 execute format('insert into %I(org,parent_id,version,snapshot) select org,id,version,internal.record_snapshot(%L,to_jsonb(p)||jsonb_build_object(''owner'',creator)) from %I p',parent||'_history',parent,parent);
 execute format('create trigger save_history after insert or update on %I for each row execute function internal.save_history()',parent);
end loop; end $$;
alter function public.clean_retained_data() rename to clean_v11_retained_data;
revoke all on function public.clean_v11_retained_data() from public,anon,authenticated,service_role;
create function public.clean_retained_data() returns void language plpgsql security definer set search_path=public as $$
declare parent text;
begin
 perform clean_v11_retained_data();
 foreach parent in array array['events','tasks','admin_records'] loop
 execute format('delete from %I h using organizations o where h.org=o.id and h.observed_at < now()-make_interval(days=>o.audit_days)',parent||'_history');
 end loop;
end $$;
revoke all on function public.clean_retained_data() from public,anon,authenticated;
grant execute on function public.clean_retained_data() to service_role;
