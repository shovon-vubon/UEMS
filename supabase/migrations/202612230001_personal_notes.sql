create table public.personal_notes (
  id uuid primary key default gen_random_uuid(),
  org uuid not null,
  owner_id uuid not null,
  title text not null check (length(title) <= 180),
  body text not null check (length(body) <= 20000),
  note_day date,
  pinned boolean not null default false,
  updated_at timestamptz not null default now(),
  version integer not null default 1,
  foreign key (org,owner_id) references public.profiles(org,id) on delete cascade,
  check (btrim(title || body) <> '')
);
create index personal_notes_list on public.personal_notes(org,owner_id,pinned desc,updated_at desc);
alter table public.personal_notes enable row level security;
revoke all on public.personal_notes from public, anon, authenticated;
grant select on public.personal_notes to authenticated;
create policy own_notes on public.personal_notes for select to authenticated
using (org=(internal.me()).org and owner_id=(internal.me()).id);

create function public.save_personal_note(item uuid, expected integer, heading text,
  content text, on_day date, is_pinned boolean, discard boolean)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare actor public.profiles;
begin
  actor := internal.me();
  if actor.id is null then raise exception 'Sign in required'; end if;
  if discard then
    delete from personal_notes where org=actor.org and owner_id=actor.id
      and id=item and version=expected;
  elsif item is null then
    insert into personal_notes(org,owner_id,title,body,note_day,pinned)
      values(actor.org,actor.id,heading,content,on_day,is_pinned);
  else
    update personal_notes set title=heading, body=content, note_day=on_day,
      pinned=is_pinned, updated_at=now(), version=version+1
      where org=actor.org and owner_id=actor.id and id=item and version=expected;
  end if;
  if not found then raise exception 'Note changed or unavailable' using errcode='P0002'; end if;
end $$;
revoke all on function public.save_personal_note(uuid,integer,text,text,date,boolean,boolean) from public,anon;
grant execute on function public.save_personal_note(uuid,integer,text,text,date,boolean,boolean) to authenticated;
