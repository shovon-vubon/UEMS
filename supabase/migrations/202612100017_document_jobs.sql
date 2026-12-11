-- Bounded private files share the database backup and tenant boundary.
create table document_jobs (
 id uuid primary key default gen_random_uuid(),org uuid not null,requester uuid not null,record_id uuid not null,
 revision int not null,format text not null check(format in ('docx','xlsx','pptx','pdf')),
 state text not null default 'Queued' check(state in ('Queued','Processing','Completed','Failed','Cancelled','Expired')),
 created_at timestamptz not null default now(),started_at timestamptz,finished_at timestamptz,
 expires_at timestamptz not null default now()+interval '24 hours',attempts int not null default 0,
 failure text,unique(org,id),foreign key(org,requester) references profiles(org,id),
 foreign key(org,record_id) references admin_records(org,id)
);
create index document_queue on document_jobs(state,created_at);
create unique index live_document_request on document_jobs(requester,record_id,revision,format)
 where state in ('Queued','Processing','Completed');
create table internal.document_payloads(
 job uuid primary key references document_jobs on delete cascade, session_id uuid not null,
 assured boolean not null, token_until timestamptz not null, lease uuid, bytes bytea check(octet_length(bytes)<=4194304)
);
revoke all on internal.document_payloads from public,anon,authenticated;
alter table document_jobs enable row level security;
revoke all on document_jobs from public,anon,authenticated;
grant select on document_jobs to authenticated;
create policy own_document_jobs on document_jobs for select using(requester=(internal.me()).id and internal.right_at('report.export',org)
 and exists(select from admin_records r where r.id=record_id));
create function internal.can_export_record(subject profiles,r admin_records) returns boolean
language sql stable set search_path=pg_catalog,public,pg_temp as $$
 select subject.org=r.org and r.state='Published' and internal.capability_for(subject,'report.export',null) and
 ((r.creator=subject.id and internal.capability_for(subject,'records.write',null) and
 (r.template_id is null or internal.capability_for(subject,'reports.author',null)) and
 (r.period_id is null or internal.capability_for(subject,'planner.manage',null))) or
 (r.reviewer=subject.id and internal.capability_for(subject,'records.review',null)))
$$;
create function public.request_document(item uuid,expected_version int,kind text) returns uuid
language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); r admin_records; job uuid;
begin
 select * into r from admin_records where id=item and org=p.org for share;
 if r.id is null or r.version is distinct from expected_version or internal.can_export_record(p,r) is not true then raise exception 'Published revision unavailable';end if;
 perform 1 from profiles where id=p.id for update;
 update document_jobs set state='Expired' where requester=p.id and expires_at<=now() and state in ('Queued','Processing','Completed');
 select id into job from document_jobs where requester=p.id and record_id=item and revision=expected_version and format=kind and state in ('Queued','Processing','Completed');
 if job is not null then return job;end if;
 if (select count(*) from document_jobs where requester=p.id and created_at>now()-interval '1 hour')>=30 then raise exception 'Hourly export limit reached';end if;
 insert into document_jobs(org,requester,record_id,revision,format) values(p.org,p.id,item,r.version,kind) returning id into job;
 insert into internal.document_payloads(job,session_id,assured,token_until) values(job,(auth.jwt()->>'session_id')::uuid,
 coalesce(auth.jwt()->>'aal'='aal2',false),least(now()+interval '1 hour',to_timestamp((auth.jwt()->>'exp')::double precision)));
 insert into audit_logs(org,actor,action,entity,record_id) values(p.org,p.id,'Requested document','document_jobs',job::text);
 return job;
end $$;
create function internal.document_authorized(j document_jobs) returns boolean language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select exists(select from profiles p join organizations o on o.id=p.org join admin_records r on r.org=o.id
 join internal.document_payloads d on d.job=j.id join auth.sessions s on s.id=d.session_id and s.user_id=p.id
 where p.id=j.requester and r.id=j.record_id and r.version=j.revision and j.expires_at>now() and d.token_until>now()
 and not exists(select from internal.denied_sessions x where x.id=d.session_id)
 and (d.assured or (not exists(select from auth.mfa_factors m where m.user_id=p.id and m.status='verified')
 and not(o.privileged_mfa_required and (p.role in ('super','admin') or p.permissions && array['user.manage','branch.manage']))))
 and internal.can_export_record(p,r))
$$;
revoke all on function internal.document_authorized(document_jobs) from public,anon,authenticated;
create function public.claim_document() returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare j document_jobs; token uuid=gen_random_uuid(); payload jsonb;
begin
 update document_jobs set state='Expired',finished_at=now() where expires_at<=now() and state in ('Queued','Processing','Completed');
 delete from internal.document_payloads d using document_jobs q where q.id=d.job and q.state in ('Expired','Cancelled');
 select * into j from document_jobs where state='Queued' or (state='Processing' and started_at<now()-interval '3 minutes')
 order by created_at,id limit 1 for update skip locked;
 if j.id is null then return null;end if;
 if j.attempts>=3 or not internal.document_authorized(j) then
  update document_jobs set state='Failed',failure='Authorization expired or retry limit reached',finished_at=now() where id=j.id;
  return null;
 end if;
 update document_jobs set state='Processing',attempts=attempts+1,started_at=now() where id=j.id;
 update internal.document_payloads set lease=token where job=j.id;
 select jsonb_build_object('id',j.id,'lease',token,'format',j.format,'title',r.title,'remarks',r.body,'revision',r.version,
 'date',j.created_at::date,'organization',o.name,'fields',coalesce(t.fields,'[]'::jsonb),'answers',coalesce(r.report_values,'{}'::jsonb))
 into payload from admin_records r join organizations o on o.id=r.org left join report_template_versions t on t.template_id=r.template_id and t.version=r.template_version
 where r.id=j.record_id;
 return payload;
end $$;
create function public.finish_document(item uuid,token uuid,encoded text) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare j document_jobs;
begin
 select * into j from document_jobs where id=item and state='Processing' for update;
 if j.id is null or not exists(select from internal.document_payloads where job=item and lease=token) then raise exception 'Lease unavailable';end if;
 if encoded is null or not internal.document_authorized(j) then
  update document_jobs set state='Failed',finished_at=now(),failure='Generation failed or authorization changed' where id=item;
 else
  if length(encoded)>5592408 then raise exception 'File exceeds 4 MiB';end if;
  update internal.document_payloads set bytes=decode(encoded,'base64'),lease=null where job=item;
  update document_jobs set state='Completed',finished_at=now(),failure=null where id=item;
  insert into audit_logs(org,actor,action,entity,record_id) values(j.org,j.requester,'Generated document','document_jobs',item::text);
 end if;
end $$;
create function public.download_document(item uuid) returns text language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); result text;
begin
 select encode(d.bytes,'base64') into result from document_jobs j join internal.document_payloads d on d.job=j.id
 join admin_records r on r.id=j.record_id where j.id=item and j.requester=p.id and j.state='Completed' and
 j.expires_at>now() and r.version=j.revision and internal.can_export_record(p,r);
 if result is null then raise exception 'Document unavailable';end if;
 return result;
end $$;
create function public.cancel_document(item uuid) returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 update document_jobs set state='Cancelled',finished_at=now() where id=item and requester=(internal.me()).id and state in ('Queued','Processing');
 if not found then raise exception 'Job unavailable';end if;
end $$;
revoke all on function public.claim_document(),public.finish_document(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.claim_document(),public.finish_document(uuid,uuid,text) to service_role;
revoke all on function public.request_document(uuid,int,text),public.download_document(uuid),public.cancel_document(uuid) from public,anon;
grant execute on function public.request_document(uuid,int,text),public.download_document(uuid),public.cancel_document(uuid) to authenticated;
