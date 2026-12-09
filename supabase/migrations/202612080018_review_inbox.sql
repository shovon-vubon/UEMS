create function public.inbox_unread() returns bigint language sql stable security invoker set search_path=public as $$
 select count(*) from notifications where person=auth.uid() and due<=now() and read_at is null
$$;
create function public.read_inbox() returns void language sql security definer set search_path=public as $$
 update notifications n set read_at=now() from internal.me() p where n.person=p.id and n.org=p.org and n.due<=now()
 and n.read_at is null and n.state<>'Superseded'
 and (n.event_id is null or exists(select from events e where e.id=n.event_id and internal.visible(e,p)))
 and (n.task_id is null or exists(select from tasks t where t.id=n.task_id and internal.task_visible(t,p)))
$$;
revoke execute on function public.inbox_unread(),public.read_inbox() from public,anon;
grant execute on function public.inbox_unread(),public.read_inbox() to authenticated;

-- Publish one content-free notification revision per affected tenant per statement.
drop trigger notification_revision on notifications;
create function internal.touch_notification_orgs() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into revisions(org) select distinct org from changed order by org on conflict(org) do update set revision=revisions.revision+1;
 return null;end $$;
create trigger notification_insert_revision after insert on notifications referencing new table as changed for each statement execute function internal.touch_notification_orgs();
create trigger notification_update_revision after update on notifications referencing new table as changed for each statement execute function internal.touch_notification_orgs();
create trigger notification_delete_revision after delete on notifications referencing old table as changed for each statement execute function internal.touch_notification_orgs();
create function internal.touch_org_settings() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into revisions(org) values(new.id) on conflict(org) do update set revision=revisions.revision+1;return new;end $$;
create trigger org_settings_revision after update on organizations for each row execute function internal.touch_org_settings();
