create function public.record_reviewers() returns table(person uuid) language sql stable security definer set search_path=pg_catalog,public,pg_temp as $$
 select r.id from internal.me() p join profiles r on r.org=p.org and r.id<>p.id and r.active
 where internal.capability_for(p,'records.write',null) and internal.capability_for(r,'records.review',null)
 order by r.display_name,r.id
$$;
revoke all on function public.record_reviewers() from public,anon;
grant execute on function public.record_reviewers() to authenticated;
alter table event_series add constraint valid_weekdays check(
 cardinality(weekdays)<=7 and array_position(weekdays,null) is null and weekdays <@ array[1,2,3,4,5,6,7]
 and (frequency='Weekly' or cardinality(weekdays)=0));
alter policy create_series on event_series with check(org=(internal.me()).org and creator=(internal.me()).id and (internal.me()).role<>'viewer'
 and maximum is not null and frequency<>'Legacy' and zone=(select timezone from organizations where id=event_series.org));

create or replace function public.edit_organization(item uuid,expected_version int,patch jsonb) returns void language plpgsql security definer set search_path=public as $$
declare o organizations;
begin
 select * into o from organizations where id=item;
 if o.id is null or not internal.admin(item) then raise exception 'Organization unavailable';end if;
 if jsonb_typeof(patch) is distinct from 'object' or patch-array['name','timezone','color','logo','default_visibility','offline_minutes','retention_days','default_reminders','cancelled_days','task_days','audit_days','device_days']<>'{}' then raise exception 'Invalid organization fields';end if;
 o=jsonb_populate_record(o,patch);
 update organizations set name=o.name,timezone=o.timezone,color=o.color,logo=o.logo,default_visibility=o.default_visibility,offline_minutes=o.offline_minutes,
 cancelled_days=o.cancelled_days,task_days=o.task_days,audit_days=o.audit_days,device_days=o.device_days,retention_days=o.retention_days,default_reminders=o.default_reminders where id=item and version=expected_version;
 if not found then raise exception 'Organization changed. Reopen its latest version.';end if;
end $$;
-- Pin search resolution for the application's definer routines, including compatibility RPCs.
do $$ declare f regprocedure; begin
 for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where p.prosecdef and (n.nspname||'.'||p.proname)=any(array[
  'internal.admin',
  'internal.assigned_right',
  'internal.audit_change',
  'internal.bump_version',
  'internal.capability_for',
  'internal.check_org_settings',
  'internal.check_participants',
  'internal.check_task',
  'internal.drop_device_sessions',
  'internal.editable',
  'internal.event_jobs',
  'internal.event_rights',
  'internal.important_alert',
  'internal.legacy_right_at',
  'internal.legacy_status',
  'internal.link_occurrence',
  'internal.me',
  'internal.member_of',
  'internal.membership_period',
  'internal.personal_job',
  'internal.project_membership',
  'internal.queue',
  'internal.record_snapshot',
  'internal.right_at',
  'internal.save_history',
  'internal.session_verified',
  'internal.sync_event_links',
  'internal.sync_lifecycle',
  'internal.task_assignment',
  'internal.task_jobs',
  'internal.task_link_visible',
  'internal.task_stamp',
  'internal.task_version',
  'internal.task_visible',
  'internal.touch',
  'internal.touch_notification_orgs',
  'internal.touch_org_settings',
  'internal.valid_target',
  'internal.validate_event',
  'internal.viewer_rights',
  'internal.visible',
  'internal.visible_candidate',
  'public.activate_organization',
  'public.announce',
  'public.assign_role',
  'public.change_admin_record',
  'public.change_lifecycle',
  'public.claim_notifications',
  'public.clean_retained_data',
  'public.clean_v11_retained_data',
  'public.create_admin_record',
  'public.create_event_series',
  'public.dashboard_counts',
  'public.dispatch_allowed',
  'public.edit_branch',
  'public.edit_event',
  'public.edit_event_series',
  'public.edit_member',
  'public.edit_membership',
  'public.edit_organization',
  'public.edit_task',
  'public.inbox_unread',
  'public.list_organizations',
  'public.log_export',
  'public.manage_profile',
  'public.mark_notification',
  'public.my_scoped_permissions',
  'public.my_sessions',
  'public.notification_action',
  'public.organization_directory',
  'public.pair_widget',
  'public.privileged_mfa_required',
  'public.provision_account',
  'public.read_inbox',
  'public.record_reviewers',
  'public.register_profile',
  'public.rename_profile',
  'public.reset_account_sessions',
  'public.restore_record_revision',
  'public.review_permissions',
  'public.revoke_role',
  'public.revoke_session',
  'public.revoke_widget',
  'public.series_versions',
  'public.set_event_owner',
  'public.set_organization_active',
  'public.set_task_status',
  'public.test_notification',
  'public.widget_agenda'
 ]) loop execute format('alter function %s set search_path=pg_catalog,public,pg_temp',f); end loop;
end $$;
create or replace function public.edit_membership(person_id uuid,expected_version int,full_name text,account_role text,is_active boolean,rights text[],branch_ids uuid[],position_name text)
 returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare p profiles=internal.me(); target profiles;
begin
 select * into target from profiles where id=person_id and org=p.org for update;
 if p.id is null or target.id is null or p.id=target.id or target.role='super' or account_role not in ('admin','editor','member','viewer') then raise exception 'Account unavailable';end if;
 if not internal.admin(p.org) and (not ('user.manage'=any(p.permissions)) or target.role not in ('member','viewer') or account_role not in ('member','viewer') or cardinality(rights)>0 or cardinality(target.permissions)>0) then raise exception 'Account management permission required';end if;
 if target.version is distinct from expected_version then raise exception 'Account changed. Reopen its latest version.';end if;
 if full_name is null or length(trim(full_name)) not between 1 and 160 then raise exception 'Invalid display name';end if;
 update profiles set role=account_role,active=is_active,permissions=rights,display_name=trim(full_name),designation=nullif(trim(position_name),'') where id=person_id;
 delete from memberships where person=person_id and not(branch=any(coalesce(branch_ids,array[]::uuid[])));
 insert into memberships(org,branch,person) select target.org,b,person_id from unnest(branch_ids)b on conflict(branch,person) do nothing;
end $$;
