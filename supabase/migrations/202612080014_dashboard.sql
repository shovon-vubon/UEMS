create function public.dashboard_counts() returns jsonb language sql stable security invoker set search_path=public as $$
 select jsonb_build_object(
 'Active users',(select count(*) from profiles where active),
 'Active branches',(select count(*) from branches where active),
 'Upcoming events',(select count(*) from events where not archived and starts>=now() and status<>'Cancelled'),
 'Upcoming important',(select count(*) from events where not archived and starts>=now() and priority<>'Normal' and status<>'Cancelled'),
 'Pending tasks',(select count(*) from tasks where status='Pending'),
 'Overdue tasks',(select count(*) from tasks where due<now() and status not in ('Cancelled','Completed')),
 'Pending acknowledgements',(select count(*) from notifications where due<=now() and acknowledged_at is null and kind ~ 'Important|Urgent'),
 'Failed dispatches',(select count(*) from notifications where state='Failed')
 ) where internal.admin((internal.me()).org)
$$;
