-- Require an authenticated principal for app RPCs. Internal service routines retain separate grants.
do $$
declare endpoint regprocedure;
begin
 for endpoint in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.proname in ('edit_event','set_task_status','my_sessions','revoke_session','rename_profile','manage_profile','edit_member','list_organizations','activate_organization','announce','mark_notification','notification_action','log_export','dashboard_counts','test_notification','pair_widget','revoke_widget') loop
 execute format('revoke execute on function %s from public,anon',endpoint);
 execute format('grant execute on function %s to authenticated,service_role',endpoint);
 end loop;
end $$;

create or replace function public.set_task_status(task_id uuid,new_status text) returns void language plpgsql security definer set search_path=public as $$
declare p profiles=internal.me();
begin
 update tasks t set status=new_status where t.id=task_id and t.org=p.org and
 (internal.right_at('task.update',t.org,t.branch) or
  (p.role <> 'viewer' and t.status<>'Cancelled' and new_status in ('Pending','In Progress','Completed') and
   (t.assignee=p.id or (t.assignee is null and internal.member_of(t.branch)))));
 if not found then raise exception 'Task unavailable';end if;
end $$;

alter table profiles add constraint permissions_without_nulls check(array_position(permissions,null) is null) not valid;
create function internal.check_org_settings() returns trigger language plpgsql set search_path=public as $$
begin
 if not exists(select from pg_timezone_names where name=new.timezone) or nullif(trim(new.name),'') is null
 or cardinality(new.default_reminders)>16 or exists(select from unnest(new.default_reminders) m where m is null or m not between 0 and 525600)
 then raise exception 'Invalid organization settings';end if;
 return new;
end $$;
create trigger verify_org_settings before insert or update of name,timezone,default_reminders on organizations for each row execute function internal.check_org_settings();
