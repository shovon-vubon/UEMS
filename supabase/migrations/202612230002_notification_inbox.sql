create index notification_inbox on public.notifications(person, due desc) where state <> 'Superseded';
