-- The organization equality below binds every row to the same actor organization.
alter policy inbox on public.notifications using (
  org = (select (internal.me()).org)
  and ((person = auth.uid() and due <= now())
       or (select internal.admin((internal.me()).org)))
  and (event_id is null or event_id in (select id from public.events))
  and (task_id is null or task_id in (select id from public.tasks))
  and state <> 'Superseded'
);
