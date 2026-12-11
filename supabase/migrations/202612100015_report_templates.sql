insert into app_permissions values ('templates.manage'),('reports.author');
insert into app_roles(code,label,branch_required) values ('template_editor','Report template editor',false),('report_author','Report author',false);
insert into app_role_permissions values ('template_editor','templates.manage'),('report_author','reports.author'),
 ('report_author','records.write'),('admin','templates.manage'),('super','templates.manage'),('admin','reports.author'),('super','reports.author');
create table report_templates (
 id uuid primary key default gen_random_uuid(),org uuid not null references organizations,
 name text not null check(length(trim(name)) between 1 and 120), unique(org,name),unique(org,id)
);
create table report_template_versions (
 org uuid not null,template_id uuid not null,version int not null check(version>0),
 heading text not null check(length(trim(heading)) between 1 and 180),fields jsonb not null,
 created_at timestamptz not null default now(),creator uuid not null,
 primary key(org,template_id,version),foreign key(org,template_id) references report_templates(org,id),
 foreign key(org,creator) references profiles(org,id)
);
alter table admin_records add column template_id uuid,add column template_version int,
 add column report_values jsonb, add foreign key(org,template_id,template_version) references report_template_versions(org,template_id,version),
 add check(num_nonnulls(template_id,template_version,report_values) in (0,3));
do $$ declare t text; begin foreach t in array array['report_templates','report_template_versions'] loop
 execute format('alter table %I enable row level security',t);
 execute format('revoke all on %I from public,anon,authenticated',t);
 execute format('grant select on %I to authenticated',t);
 execute format('create policy template_read on %I for select using(internal.right_at(''reports.author'',org) or internal.right_at(''templates.manage'',org) or internal.right_at(''records.review'',org))',t);
 execute format('create trigger template_audit after insert on %I for each row execute function internal.audit_change()',t);
 execute format('create trigger template_touch after insert on %I for each row execute function internal.touch()',t);
end loop;end $$;
create function public.publish_report_template(item uuid,expected_version int,label text,heading text,fields jsonb)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); f jsonb; keys text[]='{}'; current_version int; tid uuid;
begin
 if not internal.right_at('templates.manage',p.org) then raise exception 'Template permission required';end if;
 if jsonb_typeof(fields) is distinct from 'array' or octet_length(fields::text)>32000 then raise exception 'Invalid template';end if;
 if jsonb_array_length(fields) not between 1 and 40 then raise exception 'Use 1 to 40 fields';end if;
 for f in select value from jsonb_array_elements(fields) loop
  if jsonb_typeof(f)<>'object' or f-array['key','label','type','required','options']<>'{}' or
   coalesce(f->>'key','') !~ '^[a-z][a-z0-9_]{0,39}$' or (f->>'key')=any(keys)
   or length(trim(coalesce(f->>'label',''))) not between 1 and 120 or jsonb_typeof(f->'required') is distinct from 'boolean'
   or coalesce(f->>'type','') not in ('text','number','date','choice','checkbox','table') then raise exception 'Invalid template field';end if;
  if f->>'type'='choice' then
   if jsonb_typeof(f->'options') is distinct from 'array' then raise exception 'Choices required';end if;
   if jsonb_array_length(f->'options') not between 1 and 40 or exists(select from jsonb_array_elements(f->'options') o where jsonb_typeof(o)<>'string' or length(o#>>'{}') not between 1 and 100) then raise exception 'Invalid choices';end if;
  elsif f?'options' then raise exception 'Choices only apply to choice fields';end if;
  keys=array_append(keys,f->>'key');
 end loop;
 if item is null then
  if expected_version is distinct from 0 then raise exception 'Invalid starting version';end if;
  insert into report_templates(org,name) values(p.org,trim(label)) returning id into tid;
  current_version=0;
 else
  select id into tid from report_templates where id=item and org=p.org for update;
  if tid is null then raise exception 'Template unavailable';end if;
  select max(v.version) into current_version from report_template_versions v where v.template_id=tid;
  if expected_version is distinct from current_version then raise exception 'Template changed';end if;
 end if;
 insert into report_template_versions(org,template_id,version,heading,fields,creator)
 values(p.org,tid,current_version+1,trim(heading),fields,p.id);
 return tid;
end $$;
create function public.save_report_draft(item uuid,expected_version int,category_id uuid,review_person uuid,
 template uuid,revision int,heading text,remarks text,answers jsonb) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); t report_template_versions; r admin_records; f jsonb; v jsonb; keys text[]='{}';
begin
 if not internal.right_at('reports.author',p.org) or not internal.right_at('records.write',p.org) then raise exception 'Report author required';end if;
 select * into t from report_template_versions where org=p.org and template_id=template and version=revision;
 if t.version is null or jsonb_typeof(answers) is distinct from 'object' or octet_length(answers::text)>65536 then raise exception 'Invalid report';end if;
 for f in select value from jsonb_array_elements(t.fields) loop
  keys=array_append(keys,f->>'key'); v=answers->(f->>'key');
  if v is null or v='null' or v='""' then
   if (f->>'required')::boolean then raise exception 'Missing field: %',f->>'label';end if;
   continue;
  end if;
  case f->>'type'
   when 'number' then if jsonb_typeof(v)<>'number' then raise exception 'Number required';end if;
   when 'checkbox' then if jsonb_typeof(v)<>'boolean' then raise exception 'Boolean required';end if;
   when 'date' then if jsonb_typeof(v)<>'string' or (v#>>'{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'ISO date required';end if; perform (v#>>'{}')::date;
   when 'choice' then if not ((f->'options') @> jsonb_build_array(v)) then raise exception 'Invalid choice';end if;
   when 'text' then if jsonb_typeof(v)<>'string' or length(v#>>'{}')>8000 then raise exception 'Invalid text';end if;
   when 'table' then
    if jsonb_typeof(v)<>'array' then raise exception 'Table rows required';end if;
    if jsonb_array_length(v)>100 then raise exception 'Table exceeds 100 rows';end if;
    for v in select value from jsonb_array_elements(v) loop
     if jsonb_typeof(v)<>'array' then raise exception 'Invalid row';end if;
     if jsonb_array_length(v) not between 1 and 12 or exists(select from jsonb_array_elements(v) c where jsonb_typeof(c)<>'string' or length(c#>>'{}')>500) then raise exception 'Invalid table cells';end if;
    end loop;
  end case;
 end loop;
 if answers-keys<>'{}' then raise exception 'Unknown report fields';end if;
 if item is null then
  if expected_version is distinct from 0 then raise exception 'Invalid starting version';end if;
  item=public.create_admin_record(category_id,heading,remarks,review_person);
 else
  select * into r from admin_records where id=item and org=p.org and creator=p.id and state='Draft' for update;
  if r.id is null or r.version is distinct from expected_version or r.template_id is distinct from template
   or r.template_version is distinct from revision then raise exception 'Draft unavailable or changed';end if;
 end if;
 update admin_records set template_id=template,template_version=revision,report_values=answers,title=trim(heading),body=remarks,
 version=version+1,updated_at=now() where id=item;
 return item;
end $$;
create function internal.report_snapshot() returns trigger language plpgsql set search_path=pg_catalog,public,pg_temp as $$
begin
 select new.snapshot || case when r.template_id is null then '{}'::jsonb else jsonb_build_object(
 'template_id',r.template_id,'template_version',r.template_version,'report_values',r.report_values) end into new.snapshot from admin_records r where r.id=new.parent_id;
 return new;
end $$;
create trigger report_snapshot before insert on admin_records_history for each row execute function internal.report_snapshot();
revoke all on function public.publish_report_template(uuid,int,text,text,jsonb),public.save_report_draft(uuid,int,uuid,uuid,uuid,int,text,text,jsonb) from public,anon;
grant execute on function public.publish_report_template(uuid,int,text,text,jsonb),public.save_report_draft(uuid,int,uuid,uuid,uuid,int,text,text,jsonb) to authenticated;
