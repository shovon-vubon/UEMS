-- Self-hosted workspaces can run without Supabase Storage.
do $$
begin
  if to_regclass('storage.objects') is not null then
    create policy read_calendar_widget_installer on storage.objects
      for select to authenticated
      using (bucket_id = 'uems-widget-pilot' and name = 'uems-widget-pilot-1.1.apk'
             and (select (internal.me()).id) is not null);
  end if;
end
$$;
