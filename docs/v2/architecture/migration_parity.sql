-- Compare these aggregate signatures before and after expansion in an isolated fixture.
select count(*) events, md5(string_agg(concat_ws('/',id,org,creator,branch,starts,ends,status,version),',' order by id)) event_signature from events;
select count(*) tasks, md5(string_agg(concat_ws('/',id,org,creator,assignee,due,status,version),',' order by id)) task_signature from tasks;
select count(*) jobs,md5(string_agg(concat_ws('/',id,due,state,dedup),',' order by id)) job_signature from notifications;
select count(*) audit_rows from audit_logs;
select count(*) visible_pairs,md5(string_agg(e.id::text||p.id::text,',' order by e.id,p.id)) visibility_signature
 from events e join profiles p on p.org=e.org where internal.visible(e,p);
