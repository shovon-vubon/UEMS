select jsonb_agg(meta order by meta->>'schema',meta->>'name') from (
 select jsonb_build_object('schema',n.nspname,'name',c.relname,'rls',c.relrowsecurity,'comment',obj_description(c.oid,'pg_class'),
 'columns',(select jsonb_agg(jsonb_build_object('name',a.attname,'type',format_type(a.atttypid,a.atttypmod),
 'required',a.attnotnull,'default',pg_get_expr(d.adbin,d.adrelid),'generated',a.attgenerated,'identity',a.attidentity,
 'comment',col_description(c.oid,a.attnum),'authenticated',concat_ws(', ',
 case when has_column_privilege('authenticated',c.oid,a.attname,'SELECT') then 'read' end,
 case when has_column_privilege('authenticated',c.oid,a.attname,'INSERT') then 'insert' end,
 case when has_column_privilege('authenticated',c.oid,a.attname,'UPDATE') then 'update' end)) order by a.attnum)
 from pg_attribute a left join pg_attrdef d on d.adrelid=c.oid and d.adnum=a.attnum
 where a.attrelid=c.oid and a.attnum>0 and not a.attisdropped),
 'constraints',(select jsonb_agg(pg_get_constraintdef(k.oid) order by k.conname) from pg_constraint k where k.conrelid=c.oid),
 'policies',(select jsonb_agg(jsonb_build_object('name',policyname,'op',cmd,'using',qual,'check',with_check) order by policyname) from pg_policies where schemaname=n.nspname and tablename=c.relname),
 'indexes',(select jsonb_agg(indexdef order by indexname) from pg_indexes where schemaname=n.nspname and tablename=c.relname)) meta
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where c.relkind in ('r','p') and n.nspname in ('public','internal','auth')
) tables;
