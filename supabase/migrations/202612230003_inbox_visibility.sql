-- Resolve the signed-in profile once and allow PostgreSQL to hash visible IDs.
alter policy inbox on public.notifications using (
  org = (select (internal.me()).org)
  and (person = auth.uid() or internal.admin(org))
  and (event_id is null or event_id in (select id from public.events))
  and (task_id is null or task_id in (select id from public.tasks))
  and (due <= now() or internal.admin(org))
  and state <> 'Superseded'
);
