create function internal.session_verified() returns boolean language sql stable security definer set search_path=public as $$
 select coalesce(auth.jwt()->>'aal'='aal2',false) or not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
$$;
create or replace function internal.me() returns profiles language sql stable security definer set search_path=public as
$$ select p from profiles p where id=auth.uid() and active and internal.session_verified() $$;
create or replace function internal.admin(o uuid) returns boolean language sql stable security definer set search_path=public as
$$ select coalesce((internal.me()).role in ('admin','super') and (internal.me()).org=o,false) $$;
create or replace function internal.member_of(b uuid) returns boolean language sql stable security definer set search_path=public as
$$ select exists(select from memberships where branch=b and person=(internal.me()).id) $$;
create or replace function internal.editable(e events) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select from internal.me() p join branches b on b.id=e.branch where p.id is not null and p.org=e.org and b.active and (
 (e.visibility='Private' and p.id=e.creator and p.role <> 'viewer') or (e.visibility <> 'Private' and
 (p.role in ('super','admin') or ((p.role='editor' or 'event.update'=any(p.permissions)) and internal.member_of(e.branch) and internal.visible(e,p))))))
$$;
