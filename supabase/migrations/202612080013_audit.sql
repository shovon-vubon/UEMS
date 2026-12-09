alter table audit_logs add column changed_fields text[] not null default '{}';
create or replace function internal.audit_change() returns trigger language plpgsql security definer set search_path=public as $$
declare data jsonb=to_jsonb(new); previous jsonb=to_jsonb(old); fields text[]; verb text=tg_op; who uuid=auth.uid();
begin
 if who is null then who=nullif(current_setting('uems.provision_actor',true),'')::uuid;end if;
 select coalesce(array_agg(key order by key),'{}') into fields from jsonb_each(data) where tg_op='UPDATE' and value is distinct from previous->key
 and key not in ('version','updated','modified_by','updated_at');
 if tg_table_name='events' and tg_op='UPDATE' then
 verb=case when data->>'status'='Cancelled' and previous->>'status'<>'Cancelled' then 'Cancelled'
 when data->>'archived'<>previous->>'archived' then case when (data->>'archived')::boolean then 'Archived' else 'Restored' end
 when 'starts'=any(fields) or 'ends'=any(fields) then 'Rescheduled' else 'Updated' end;
 elsif tg_table_name='tasks' and (tg_op='INSERT' or 'assignee'=any(fields)) then verb='Assigned';
 end if;
 insert into audit_logs(org,actor,action,entity,record_id,changed_fields) values(coalesce((data->>'org')::uuid,(data->>'id')::uuid),who,verb,tg_table_name,coalesce(data->>'id',data->>'person'),fields);return new;end $$;
create function public.provision_account(person uuid,organization uuid,organization_name text,login_name text,full_name text,account_role text,rights text[],branch_ids uuid[],actor uuid) returns void language plpgsql security definer set search_path=public as $$
begin perform set_config('uems.provision_actor',coalesce(actor::text,''),true);
 if organization_name is not null then
 if length(trim(organization_name)) not between 1 and 180 then raise exception 'Invalid organization name';end if;
 insert into organizations(id,name) values(organization,trim(organization_name));end if;
 perform public.register_profile(person,organization,login_name,full_name,account_role,rights,branch_ids);end $$;
revoke all on function public.provision_account(uuid,uuid,text,text,text,text,text[],uuid[],uuid) from public,anon,authenticated;
grant execute on function public.provision_account(uuid,uuid,text,text,text,text,text[],uuid[],uuid) to service_role;
