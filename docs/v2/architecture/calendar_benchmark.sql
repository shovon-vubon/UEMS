-- Run in a disposable, provisioned fictional fixture. All load rows roll back.
begin;
insert into events(org,branch,creator,title,starts,ends,visibility,reminders)
select p.org,b.id,p.id,'Fictional benchmark appointment',now()+i*interval '1 hour',
 now()+(i+1)*interval '1 hour','Organization','{}'
from (select id,org from profiles where role='super' and active limit 1) p
join lateral(select id from branches where org=p.org and active limit 1)b on true
cross join generate_series(1,3000)i;
analyze events;
do $$ declare principal record;
begin
 select p.id,s.id as sid into strict principal from profiles p join auth.sessions s on s.user_id=p.id
 where p.active and p.role='super' order by s.created_at desc limit 1;
 perform set_config('request.jwt.claims',jsonb_build_object('sub',principal.id,'session_id',principal.sid,'aal','aal2')::text,true);
end $$;
set local role authenticated;
explain(analyze,timing off) select id,starts,ends from events where org=(select (internal.me()).org)
 and starts<now()+interval '30 days' and ends>now() order by starts;
rollback;
