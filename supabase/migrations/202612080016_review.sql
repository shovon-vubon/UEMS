-- Keep scheduling changes and their notification replacements in the same transaction.
create or replace function internal.event_jobs() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles; minutes int; d timestamptz; k text;
begin
 if tg_op='UPDATE' and (new.starts,new.ends,new.status,new.reminders,new.archived,new.priority,new.visibility,new.branch,new.audience,new.selected_branches)
 is not distinct from (old.starts,old.ends,old.status,old.reminders,old.archived,old.priority,old.visibility,old.branch,old.audience,old.selected_branches) then return new; end if;
 update notifications set state='Superseded',lease=null where event_id=new.id and state in ('Queued','Dispatch attempted')
 and (kind like '%reminder' or new.archived or new.status in ('Draft','Completed','Postponed') or (new.status='Cancelled' and kind<>'Event cancelled')
 or not exists(select from profiles recipient where recipient.id=notifications.person and internal.visible(new,recipient)));
 if new.archived or new.status in ('Completed','Draft') then return new; end if;
 for p in select * from profiles where org=new.org and internal.visible(new,profiles) loop
 if tg_op='UPDATE' and ((new.status='Cancelled' and old.status<>'Cancelled') or
 (new.status not in ('Cancelled','Postponed') and (new.starts,new.ends) is distinct from (old.starts,old.ends))) then
 k=case when new.status='Cancelled' then 'Event cancelled' else 'Event rescheduled' end;
 perform internal.queue(new.org,p.id,new.id,null,k,now(),concat_ws('/',new.id,new.version,p.id,k)); end if;
 if new.status not in ('Cancelled','Postponed') then
 foreach minutes in array new.reminders loop d=new.starts-make_interval(mins=>minutes);
 if d>=now() then perform internal.queue(new.org,p.id,new.id,null,new.priority||' event reminder',d,concat_ws('/',new.id,new.version,p.id,minutes)); end if;
 end loop;
 for d in select fire_at from personal_reminders where event_id=new.id and person=p.id and fire_at>=now() and fire_at<=new.ends loop
 perform internal.queue(new.org,p.id,new.id,null,'Personal reminder',d,concat_ws('/',new.id,new.version,p.id,d)); end loop;
 end if;end loop; return new; end $$;

create or replace function internal.task_jobs() returns trigger language plpgsql security definer set search_path=public as $$
declare p profiles; k text; d timestamptz; assignment_changed boolean;
begin
 assignment_changed=tg_op='INSERT' or (new.assignee,new.branch) is distinct from (old.assignee,old.branch);
 if not assignment_changed and (new.due,new.reminder_minutes,new.status) is not distinct from (old.due,old.reminder_minutes,old.status) then return new; end if;
 update notifications set state='Superseded',lease=null where task_id=new.id and state in ('Queued','Dispatch attempted')
 and (kind<>'New task assigned' or assignment_changed or new.status in ('Cancelled','Completed'));
 if new.status in ('Cancelled','Completed') then return new;end if;
 for p in select * from profiles where org=new.org and active and (id=new.assignee or (new.assignee is null and exists(select from memberships where person=profiles.id and branch=new.branch))) loop
 foreach k in array array['New task assigned','Task deadline approaching','Task overdue'] loop
 if k='New task assigned' and not assignment_changed then continue;end if;
 d=case k when 'New task assigned' then now() when 'Task overdue' then greatest(now(),new.due) else new.due-make_interval(mins=>new.reminder_minutes) end;
 if d>=now() then perform internal.queue(new.org,p.id,null,new.id,k,d,concat_ws('/',new.id,p.id,k,txid_current()));end if;
 end loop;end loop;return new;end $$;

create or replace function internal.personal_job() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.fire_at < now() or not exists(select from events where id=new.event_id and ends>=new.fire_at and not archived and status not in ('Draft','Cancelled','Completed','Postponed')) then raise exception 'Choose a future reminder within the event schedule'; end if;
 perform internal.queue(new.org,new.person,new.event_id,null,'Personal reminder',new.fire_at,new.id::text);return new;end $$;

create or replace function internal.session_verified() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from auth.sessions s where s.id=nullif(auth.jwt()->>'session_id','')::uuid and s.user_id=auth.uid())
 and (coalesce(auth.jwt()->>'aal'='aal2',false) or not exists(select from auth.mfa_factors where user_id=auth.uid() and status='verified'))
 and not exists(select from internal.denied_sessions where id=nullif(auth.jwt()->>'session_id','')::uuid)
$$;

create or replace function public.edit_event(item uuid,expected_version int,patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare prior events; proposed events;
begin select * into prior from events where id=item for update;
 if prior.id is null or not coalesce(internal.editable(prior),false) then raise exception 'Event unavailable'; end if;
 if prior.version is distinct from expected_version then raise exception 'This event changed. Close and reopen its latest version.'; end if;
 if exists(select from jsonb_object_keys(patch) k where k not in ('branch','title','description','location','starts','ends','all_day','priority','status','visibility','audience','selected_branches','reminders','archived','offline_allowed','participants')) then raise exception 'Invalid event field'; end if;
 proposed=jsonb_populate_record(prior,patch);
 if not coalesce(internal.editable(proposed),false) then raise exception 'Destination unavailable'; end if;
 update events set branch=proposed.branch,title=proposed.title,description=proposed.description,location=proposed.location,
 starts=proposed.starts,ends=proposed.ends,all_day=proposed.all_day,priority=proposed.priority,status=proposed.status,
 visibility=proposed.visibility,audience=proposed.audience,selected_branches=proposed.selected_branches,reminders=proposed.reminders,
 archived=proposed.archived,participants=proposed.participants,offline_allowed=proposed.offline_allowed where id=item; end $$;

create or replace function public.dispatch_allowed(item uuid,token uuid) returns boolean language sql security definer set search_path=public as $$
 select exists(select from notifications n join profiles p on p.id=n.person left join events e on e.id=n.event_id left join tasks t on t.id=n.task_id
 where n.id=item and n.lease=token and n.state='Dispatch attempted' and p.active and p.org=n.org and exists(select from organizations o where o.id=n.org and o.active)
 and (e.id is null or (internal.visible(e,p) and not e.archived and ((n.kind='Event cancelled' and e.status='Cancelled') or (n.kind<>'Event cancelled' and e.status not in ('Draft','Cancelled','Postponed','Completed') and e.ends>=now()))))
 and (t.id is null or (t.status not in ('Cancelled','Completed') and (n.kind<>'Task deadline approaching' or t.due>=now()) and (t.assignee=p.id or (t.assignee is null and exists(select from memberships where branch=t.branch and person=p.id))))));
$$;
