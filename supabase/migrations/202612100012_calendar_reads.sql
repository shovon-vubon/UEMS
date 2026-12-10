-- Cache the same session principal once per statement. Re-evaluate record visibility for each row.
alter policy event_read on events using(internal.visible(events,(select internal.me())));
alter policy task_read on tasks using(internal.task_visible(tasks,(select internal.me())));
