import { PGlite } from "@electric-sql/pglite";
import { beforeAll, afterAll, it, expect } from "vitest";
import { readFile, readdir } from "node:fs/promises";
const pg = new PGlite(),
  ids = Array.from({ length: 12 }, () => crypto.randomUUID());
const [
  org,
  other,
  admin,
  editor,
  viewer,
  outsider,
  inactive,
  branch,
  second,
  foreignBranch,
  event,
  privateEvent,
] = ids;
async function user(id) {
  await pg.exec("reset role");
  await pg.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  await pg.exec("set role authenticated");
}
const query = (s, v) => pg.query(s, v).then((r) => r.rows);
beforeAll(async () => {
  await pg.exec(
    "create schema auth;create table auth.users(id uuid primary key);create table auth.sessions(id uuid,user_id uuid,created_at timestamptz);create table auth.mfa_factors(user_id uuid,status text);create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',current_setting('request.jwt.claim.sub',true))$$;create role anon;create role authenticated;create role service_role bypassrls;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$; grant usage on schema auth to authenticated;create publication supabase_realtime;",
  );
  const migrations = (await readdir("supabase/migrations")).sort();
  const staff = migrations.find((f) => f.endsWith("_staff_agenda.sql"));
  for (const f of migrations.filter((f) => f < staff))
    await pg.exec(await readFile("supabase/migrations/" + f, "utf8"));
  for (const o of [org, other])
    await query("insert into organizations(id,name) values($1,$2)", [
      o,
      "Fictional",
    ]);
  for (const [i, id] of [admin, editor, viewer, outsider, inactive].entries()) {
    await query("insert into auth.users values($1)", [id]);
    await query("insert into auth.sessions values($1,$1,now())", [id]);
    await query(
      "insert into profiles(id,org,username,display_name,role,active) values($1,$2,$3,$3,$4,$5)",
      [
        id,
        id === outsider ? other : org,
        "person" + i,
        ["admin", "editor", "viewer", "admin", "member"][i],
        id !== inactive,
      ],
    );
  }
  for (const [i, b] of [branch, second, foreignBranch].entries())
    await query(
      "insert into branches(id,org,name,color) values($1,$2,$3,'#123456')",
      [b, i === 2 ? other : org, "Branch " + i],
    );
  await query("insert into memberships values($1,$2,$3)", [
    org,
    branch,
    editor,
  ]);
  await user(admin);
  for (const [id, vis, b] of [
    [event, "Organization", second],
    [privateEvent, "Private", branch],
  ])
    await query(
      "insert into events(id,org,branch,title,starts,ends,visibility,reminders) values($1,$2,$3,'Review',now()+interval '1 hour',now()+interval '2 hours',$4,'{15}')",
      [id, org, b, vis],
    );
  await pg.exec("reset role");
  const parity = await readFile(
    "docs/v2/architecture/migration_parity.sql",
    "utf8",
  );
  const snapshot = async () => (await pg.exec(parity)).map((r) => r.rows);
  const before = await snapshot();
  for (const f of migrations.filter((f) => f >= staff))
    await pg.exec(await readFile("supabase/migrations/" + f, "utf8"));
  // The two fixture organizations each receive an audited cancellation policy change.
  const after = await snapshot();
  expect(await query("select id from organizations where cancelled_days=90 and event_months=12")).toHaveLength(2);
  const updates = await query(
    "select org from audit_logs where entity='organizations' and action='UPDATE'",
  );
  expect(updates.map((row) => row.org).sort()).toEqual([org, other].sort());
  expect(after).toEqual(before.map((result) =>
    result[0]?.audit_rows === undefined ? result : [{ audit_rows: Number(result[0].audit_rows) + updates.length }],
  ));
});
afterAll(() => pg.close());
it("calculates the review anniversary in local time, including leap day and DST", async () => {
  const [row] = await query(`select
    internal.review_date('2024-02-29 15:00+06','Asia/Dhaka',12)='2025-02-28 15:00+06' as leap,
    internal.review_date('2026-02-20 09:00-05','America/New_York',1)='2026-03-20 09:00-04' as dst`);
  expect(row).toEqual({ leap: true, dst: true });
});
it("restricts the review period to a version-checked organization admin setting", async () => {
  const change = (version, months) => query(
    "select edit_organization($1,$2,jsonb_build_object('event_months',$3::int))",
    [org, version, months],
  );
  await user(admin);
  const [{version}] = await query("select version from organizations where id=$1",[org]);
  await user(editor);
  await expect(change(version, 6)).rejects.toThrow();
  await user(admin);
  await expect(change(version, 13)).rejects.toThrow();
  await change(version, 6);
  await expect(change(version, 12)).rejects.toThrow(/changed/);
  await change(version + 1, 12);
  await pg.exec("reset role");
});
it("only purges an exported, approved, unchanged and unlinked occurrence", async () => {
  const [old, recent, changed, linked, hidden] = Array.from({ length: 5 }, () => crypto.randomUUID());
  await user(admin);
  for (const id of [old, recent, changed, linked, hidden]) {
    if (id === hidden) await user(editor);
    await query(
      `insert into events(id,org,branch,title,starts,ends,visibility,reminders)
       values($1,$2,$3,'Fictional review',now()-interval '14 months',
         now()-make_interval(months=>$4),$5,'{}')`,
      [id, org, branch, id === recent ? 11 : 13, id === hidden ? "Private" : "Organization"],
    );
  }
  const archive = () => query("select id from event_archive where id=any($1::uuid[])", [[old, hidden]]);
  const download = (id) => query("select export_past_event($1,1)", [id]);
  const approve = (id) => query("select approve_event_deletion($1,1)", [id]);
  const clean = async () => {
    await pg.exec("reset role; set role service_role; select clean_retained_data()");
    await user(admin);
  };
  for (const actor of [editor, outsider]) {
    await user(actor);
    expect(await archive()).toEqual([]);
    await expect(download(old)).rejects.toThrow();
    await expect(approve(old)).rejects.toThrow();
  }
  await user(admin);
  expect(await archive()).toEqual([{ id: old }]);
  await expect(download(hidden)).rejects.toThrow();
  await expect(approve(old)).rejects.toThrow(/Export/);
  await expect(query("select clean_retained_data()")).rejects.toThrow();
  await expect(query("update event_retention_reviews set approved_at=now()")).rejects.toThrow();
  await download(old);
  await pg.exec("reset role");
  await query("update event_retention_reviews set exported_at=now()-interval '25 hours' where event_id=$1", [old]);
  await user(admin);
  await expect(approve(old)).rejects.toThrow(/Export/);
  await download(recent);
  await expect(approve(recent)).rejects.toThrow(/eligible/);
  for (const id of [old, changed, linked]) await download(id);
  await clean();
  expect(await archive()).toHaveLength(1);
  for (const id of [old, changed, linked]) await approve(id);
  await pg.exec("reset role");
  await query("update events set title='Revised' where id=$1", [changed]);
  await query("insert into tasks(org,branch,title,due,event_id,creator) values($1,$2,'Hold',now(),$3,$4)", [org,branch,linked,admin]);
  await clean();
  expect(await archive()).toHaveLength(0);
  expect(await query("select action from audit_logs where record_id=$1 and action='DELETE' and actor=$2", [old, admin])).toHaveLength(1);
  expect(await query("select event_id from event_retention_reviews where event_id=$1", [old])).toHaveLength(0);
  expect(await query("select id from events where id=any($1::uuid[])", [[changed, linked, recent]])).toHaveLength(3);
  await expect(approve(changed)).rejects.toThrow();
  await expect(approve(linked)).rejects.toThrow(/linked task/);
  await pg.exec("reset role");
  await query("delete from tasks where event_id=$1", [linked]);
  await query("delete from events where id=any($1::uuid[])", [[changed, linked, recent, hidden]]);
});
it("redeems widget setup once and preserves the current widget until redemption", async () => {
  await user(editor);
  const [{ token }] = await query("select pair_widget() as token");
  const [{ ticket }] = await query("select begin_widget_setup() as ticket");
  await expect(
    query("select finish_widget_setup($1)", [ticket]),
  ).rejects.toThrow();
  await pg.exec("reset role; set role service_role");
  await query("select widget_agenda($1)", [token]);
  const [{ replacement }] = await query(
    "select finish_widget_setup($1) as replacement",
    [ticket],
  );
  await expect(
    query("select finish_widget_setup($1)", [ticket]),
  ).rejects.toThrow();
  await expect(query("select widget_agenda($1)", [token])).rejects.toThrow();
  await query("select widget_agenda($1)", [replacement]);
  await user(editor);
  const [{ pending }] = await query("select begin_widget_setup() as pending");
  await query("select revoke_widget()");
  await pg.exec("reset role; set role service_role");
  await expect(
    query("select finish_widget_setup($1)", [pending]),
  ).rejects.toThrow();
});
it("groups the widget month by workspace dates and filters private events", async () => {
  await user(viewer);
  const [{ token }] = await query("select pair_widget() as token");
  await expect(query("select widget_month($1,0)", [token])).rejects.toThrow();
  await pg.exec("reset role; set role service_role");
  const [{ page }] = await query("select widget_month($1,0) as page", [token]);
  const chips = Object.values(page.days).flatMap((day) =>
    day.items.map((item) => item.id),
  );
  expect(chips).toContain(event);
  expect(chips).not.toContain(privateEvent);
  expect(page.can_create).toBe(false);
  const [{ following }] = await query(
    "select widget_month($1,1) as following",
    [token],
  );
  expect(following.month > page.month).toBe(true);
  await user(viewer);
  await query("select revoke_widget()");
  await pg.exec("reset role; set role service_role");
  await expect(query("select widget_month($1,0)", [token])).rejects.toThrow(
    "Device access expired",
  );
});
it("filters private events and private notifications in direct queries", async () => {
  await user(viewer);
  expect((await query("select id from events")).map((r) => r.id)).toEqual([
    event,
  ]);
  expect(
    await query("select id from notifications where event_id=$1", [
      privateEvent,
    ]),
  ).toEqual([]);
});
it("isolates a different organization, even for its admin", async () => {
  await user(outsider);
  expect(await query("select * from events")).toEqual([]);
  expect(await query("select id from profiles where org=$1", [org])).toEqual(
    [],
  );
});
it("rejects viewer writes, role escalation and worker access", async () => {
  await user(viewer);
  await expect(
    query('select edit_event($1,1,\'{"title":"changed"}\')', [event]),
  ).rejects.toThrow();
  await expect(
    query("update profiles set role='admin' where id=$1", [viewer]),
  ).rejects.toThrow();
  await expect(query("select * from claim_notifications(5)")).rejects.toThrow();
});
it("prevents editing an unassigned branch", async () => {
  await user(editor);
  await expect(
    query('select edit_event($1,1,\'{"status":"Cancelled"}\')', [event]),
  ).rejects.toThrow();
});
it("denies access to inactive accounts", async () => {
  await user(inactive);
  expect(await query("select id from events")).toEqual([]);
  expect(await query("select id from organizations")).toEqual([]);
});
it("validates organization foreign keys and event durations", async () => {
  await user(admin);
  for (const [b, h] of [
    [foreignBranch, 1],
    [branch, -1],
  ])
    await expect(
      query(
        "insert into events(org,branch,title,starts,ends) values($1,$2,'Review',now(),now()+make_interval(hours=>$3))",
        [org, b, h],
      ),
    ).rejects.toThrow();
});
it("reconciles reminders on reschedule and cancellation and rejects stale updates", async () => {
  await user(admin);
  const old = await query("select id from notifications where event_id=$1", [
    event,
  ]);
  expect(old.length).toBeGreaterThan(0);
  await query(
    "select edit_event($1,1,jsonb_build_object('starts',now()+interval '90 minutes'))",
    [event],
  );
  await expect(
    query("select edit_event($1,1,'{}')", [event]),
  ).rejects.toThrow();
  await query('select edit_event($1,2,\'{"status":"Cancelled"}\')', [event]);
  expect(
    await query(
      "select id from notifications where event_id=$1 and kind like '%reminder' and state='Queued'",
      [event],
    ),
  ).toEqual([]);
  expect(
    (await query("select id from audit_logs where entity='events'")).length,
  ).toBeGreaterThan(2);
});
it("leases due jobs once, rechecks recipients and records acknowledgement", async () => {
  await user(viewer);
  await query("select test_notification()");
  await pg.exec("reset role");
  const jobs = await query("select * from claim_notifications(50)");
  const n = jobs.find((n) => n.kind === "Device test");
  expect(n).toBeTruthy();
  expect(
    (await query("select dispatch_allowed($1,$2) ok", [n.id, n.lease]))[0].ok,
  ).toBe(true);
  expect(await query("select * from claim_notifications(50)")).toEqual([]);
  await user(viewer);
  await query("select mark_notification($1,true)", [n.id]);
  expect(
    (
      await query("select acknowledged_at from notifications where id=$1", [
        n.id,
      ])
    )[0].acknowledged_at,
  ).toBeTruthy();
});

it("requires a live session and an explicit base version", async () => {
  await user(admin);
  await expect(
    query("select edit_event($1,null,'{}')", [event]),
  ).rejects.toThrow();
  await pg.exec("reset role");
  await query("delete from auth.sessions where id=$1", [viewer]);
  await user(viewer);
  expect(await query("select id from profiles")).toEqual([]);
});
it("keeps pending task delivery identities across description edits", async () => {
  await user(admin);
  const [t] = await query(
    "insert into tasks(org,branch,title,due,assignee) values($1,$2,'Review task',now()+interval '1 day',$3) returning id",
    [org, branch, editor],
  );
  const pending = () =>
    query("select id,kind from notifications where task_id=$1 order by id", [
      t.id,
    ]);
  const original = await pending();
  expect(original.length).toBe(3);
  await query('select edit_task($1,1,\'{"description":"Notes"}\')', [t.id]);
  expect(await pending()).toEqual(original);
  await query(
    "select edit_task(id,version,jsonb_build_object('due',due+interval '2 hours')) from tasks where id=$1",
    [t.id],
  );
  const next = await pending();
  expect(next).toHaveLength(3);
  expect(next.find((n) => n.kind === "New task assigned")).toEqual(
    original.find((n) => n.kind === "New task assigned"),
  );
  await query('select edit_task($1,3,\'{"status":"Completed"}\')', [t.id]);
  expect(await pending()).toEqual([]);
});

it("marks the full due inbox while preserving future and other users' receipts", async () => {
  await pg.exec("reset role");
  await query(
    `insert into notifications(org,person,kind,due,available,dedup)
     select $1, case when i=503 then $3::uuid else $2::uuid end,
       'Review', now() + (case when i=502 then interval '1 day' else interval '-1 day' end),
       now(), 'inbox-review-' || i from generate_series(1,503) i`,
    [org, editor, admin],
  );
  await user(editor);
  const [before] = await query("select inbox_unread()::int as count");
  expect(before.count).toBeGreaterThanOrEqual(501);
  await query("select read_inbox()");
  expect(await query("select inbox_unread()::int as count")).toEqual([
    { count: 0 },
  ]);
  await pg.exec("reset role");
  const unread = await query(
    "select dedup from notifications where dedup like 'inbox-review-%' and read_at is null order by dedup",
  );
  expect(unread.map((row) => row.dedup)).toEqual([
    "inbox-review-502",
    "inbox-review-503",
  ]);
});

it("serializes task edits and rejects stale changes without changing receipts", async () => {
  await user(admin);
  const [task] = await query(
    "insert into tasks(org,branch,title,due,assignee) values($1,$2,'Version check',now()+interval '2 days',$3) returning id",
    [org, branch, editor],
  );
  const edit = (version, patch) =>
    query("select edit_task($1,$2,$3::jsonb)", [
      task.id,
      version,
      JSON.stringify(patch),
    ]);
  await edit(1, { title: "First edit" });
  await expect(edit(1, { status: "Completed" })).rejects.toThrow(/changed/);
  await expect(edit(2, { branch: foreignBranch })).rejects.toThrow(
    /Invalid task/,
  );
  await expect(edit(2, { due: "yesterday" })).rejects.toThrow(/Deadline/);
  await expect(
    query("update tasks set title='Direct' where id=$1", [task.id]),
  ).rejects.toThrow(/permission/);
  await user(outsider);
  await expect(edit(2, { title: "Outside" })).rejects.toThrow(/unavailable/);
  await user(admin);
  expect(
    await query("select title,status,version from tasks where id=$1", [
      task.id,
    ]),
  ).toEqual([{ title: "First edit", status: "Pending", version: 2 }]);
});

it("keeps enrollment reachable while denying unverified privileged sessions under tenant policy", async () => {
  await pg.exec("reset role");
  await query(
    "update organizations set privileged_mfa_required=true where id=$1",
    [org],
  );
  try {
    await user(admin);
    expect(await query("select privileged_mfa_required() as required")).toEqual(
      [{ required: true }],
    );
    expect(await query("select id from organizations")).toEqual([]);
    await user(editor);
    expect(await query("select privileged_mfa_required() as required")).toEqual(
      [{ required: false }],
    );
    expect(await query("select id from organizations")).toEqual([{ id: org }]);
  } finally {
    await pg.exec("reset role");
    await query(
      "update organizations set privileged_mfa_required=false where id=$1",
      [org],
    );
  }
});

it("rejects new viewer write grants and preserves the original role on failure", async () => {
  await pg.exec("reset role");
  await expect(
    query("update profiles set permissions=array['user.manage'] where id=$1", [
      viewer,
    ]),
  ).rejects.toThrow(/Viewers/);
  expect(
    await query("select permissions from profiles where id=$1", [viewer]),
  ).toEqual([{ permissions: [] }]);
});

it("rejects non-finite dates and prevents linking a task to an unreadable event", async () => {
  await user(editor);
  await expect(
    query(
      "insert into tasks(org,branch,title,due) values($1,$2,'Date check','infinity')",
      [org, branch],
    ),
  ).rejects.toThrow(/finite/);
  await expect(
    query(
      "insert into tasks(org,branch,title,due,event_id) values($1,$2,'Link check',now()+interval '1 hour',$3)",
      [org, branch, privateEvent],
    ),
  ).rejects.toThrow(/Linked event unavailable/);
});

it("scopes branch staff rights to an active assignment and preserves membership history", async () => {
  await pg.exec("reset role");
  const staff = crypto.randomUUID();
  await query("insert into auth.users values($1)", [staff]);
  await query("insert into auth.sessions values($1,$1,now())", [staff]);
  await query(
    "insert into profiles(id,org,username,display_name,role) values($1,$2,'scoped.staff','Scoped staff','member')",
    [staff, org],
  );
  for (const b of [branch, second])
    await query("insert into memberships values($1,$2,$3)", [org, b, staff]);
  await user(admin);
  const [a] = await query(
    "select assign_role($1,'branch_staff',$2,now(),now()+interval '1 day') as id",
    [staff, branch],
  );
  await expect(
    query("select assign_role($1,'admin',null,now(),null)", [staff]),
  ).rejects.toThrow(/Invalid role/);
  await query(
    "select assign_role($1,'branch_staff',$2,now()-interval '2 days',now()-interval '1 day')",
    [staff, second],
  );
  await user(staff);
  expect(
    await query(
      "select branch from my_scoped_permissions() where permission='event.create'",
    ),
  ).toEqual([{ branch }]);
  const insert = (b) =>
    query(
      "insert into events(org,branch,title,starts,ends,visibility) values($1,$2,'Fictional orientation',now(),now()+interval '1 hour','Branch') returning id",
      [org, b],
    );
  const [e] = await insert(branch);
  await expect(insert(second)).rejects.toThrow();
  await expect(
    query("select edit_event($1,1,'{}')", [privateEvent]),
  ).rejects.toThrow(/unavailable/);
  await user(admin);
  await query("select revoke_role($1)", [a.id]);
  await user(staff);
  await expect(query("select edit_event($1,1,'{}')", [e.id])).rejects.toThrow(
    /unavailable/,
  );
  await expect(insert(branch)).rejects.toThrow();
  await pg.exec("reset role");
  await query("delete from memberships where person=$1 and branch=$2", [
    staff,
    branch,
  ]);
  expect(
    await query(
      "select ended_at is not null as ended from branch_membership_history where person=$1 and branch=$2",
      [staff, branch],
    ),
  ).toEqual([{ ended: true }]);
});

it("normalizes audiences separately from participants and keeps prior versions creator-only", async () => {
  await user(admin);
  const [e] = await query(
    "insert into events(org,branch,title,starts,ends,visibility,audience,participants) values($1,$2,'Restricted draft',now(),now()+interval '1 hour','Selected users',array[$3::uuid],array[$4::uuid]) returning id",
    [org, branch, editor, inactive],
  );
  expect(
    await query("select person from event_participants where event_id=$1", [
      e.id,
    ]),
  ).toEqual([{ person: inactive }]);
  await user(editor);
  expect(await query("select id from events where id=$1", [e.id])).toHaveLength(
    1,
  );
  expect(
    await query("select version from events_history where parent_id=$1", [
      e.id,
    ]),
  ).toEqual([]);
  await user(admin);
  await query(
    "select edit_event($1,1,jsonb_build_object('visibility','Private','audience','[]'::jsonb))",
    [e.id],
  );
  expect(
    await query(
      "select version from events_history where parent_id=$1 order by version",
      [e.id],
    ),
  ).toEqual([{ version: 1 }, { version: 2 }]);
  await user(editor);
  expect(
    await query("select person from event_participants where event_id=$1", [
      e.id,
    ]),
  ).toEqual([]);
  expect(await query("select id from events where id=$1", [e.id])).toEqual([]);
});
it("versions independent review decisions and denies cross-tenant record access", async () => {
  await user(admin);
  const [category] = await query(
    "insert into record_categories(org,name,requires_review) values($1,'Fictional guidance',true) returning id",
    [org],
  );
  await query("select assign_role($1,'reviewer',null,now(),null)", [editor]);
  const [r] = await query(
    "select create_admin_record($1,'Office hours','Draft text',$2) id",
    [category.id, editor],
  );
  const act = (version, name) =>
    query("select change_admin_record($1,$2,$3)", [r.id, version, name]);
  await user(editor);
  expect(
    await query("select id from admin_records where id=$1", [r.id]),
  ).toEqual([]);
  await user(admin);
  await act(1, "Submit");
  await expect(act(2, "Approve")).rejects.toThrow(/unavailable/);
  await user(outsider);
  expect(
    await query("select id from admin_records where id=$1", [r.id]),
  ).toEqual([]);
  await user(editor);
  await expect(act(1, "Approve")).rejects.toThrow(/changed/);
  await act(2, "Approve");
  await user(admin);
  await act(3, "Archive");
  await act(4, "Restore");
  expect(
    await query("select state,version from admin_records where id=$1", [r.id]),
  ).toEqual([{ state: "Draft", version: 5 }]);
  expect(
    await query(
      "select version from admin_records_history where parent_id=$1",
      [r.id],
    ),
  ).toHaveLength(5);
  await expect(
    query("delete from admin_records_history where parent_id=$1", [r.id]),
  ).rejects.toThrow();
});
it("expands monthly dates without clipping and rolls back a stale multi-occurrence edit", async () => {
  await user(admin);
  const patch = {
    branch,
    title: "Fictional monthly review",
    starts: "2028-01-31T03:00:00Z",
    ends: "2028-01-31T04:00:00Z",
    visibility: "Organization",
  };
  const [s] = await query(
    "select create_event_series($1::jsonb,'Monthly',1,'{}',3,null) id",
    [JSON.stringify(patch)],
  );
  const items = await query(
    "select id,to_char(starts at time zone 'UTC','YYYY-MM-DD') as occurrence_day from events where series_id=$1 order by starts",
    [s.id],
  );
  expect(items.map((x) => x.occurrence_day)).toEqual([
    "2028-01-31",
    "2028-03-31",
    "2028-05-31",
  ]);
  const versions = await query("select series_versions($1,'Future') v", [
    items[1].id,
  ]);
  expect(Object.keys(versions[0].v)).toHaveLength(2);
  await query('select edit_event($1,1,\'{"title":"Exception"}\')', [
    items[2].id,
  ]);
  await expect(
    query(
      "select edit_event_series($1,'Future',$2::jsonb,'{\"title\":\"Updated\"}')",
      [items[1].id, JSON.stringify(versions[0].v)],
    ),
  ).rejects.toThrow(/changed/);
  await query(
    "select edit_event_series($1,'Future',series_versions($1,'Future'),'{\"priority\":\"Important\"}')",
    [items[1].id],
  );
  expect(
    await query(
      "select title,priority from events where series_id=$1 order by starts",
      [s.id],
    ),
  ).toEqual([
    { title: patch.title, priority: "Normal" },
    { title: patch.title, priority: "Important" },
    { title: "Exception", priority: "Important" },
  ]);
});
it("rejects stale organization and branch settings and keeps designation independent of grants", async () => {
  await user(admin);
  const [b] = await query("select version from branches where id=$1", [branch]);
  await query(
    'select edit_branch($1,$2,\'{"description":"Fictional branch"}\')',
    [branch, b.version],
  );
  await expect(
    query("select edit_branch($1,$2,'{}')", [branch, b.version]),
  ).rejects.toThrow(/changed/);
  const [o] = await query("select version from organizations where id=$1", [
    org,
  ]);
  await query("select edit_organization($1,$2,'{}')", [org, o.version]);
  await expect(
    query("select edit_organization($1,$2,'{}')", [org, o.version]),
  ).rejects.toThrow(/changed/);
});

it("keeps publication, scheduling and outcome separate and appends restored revisions", async () => {
  await user(admin);
  const [e] = await query(
    "insert into events(org,branch,title,starts,ends,visibility) values($1,$2,'Historical appointment',now()-interval '2 days',now()-interval '1 day','Private') returning id",
    [org, branch],
  );
  expect(
    await query("select completion from event_lifecycle where event_id=$1", [
      e.id,
    ]),
  ).toEqual([{ completion: "Unspecified" }]);
  await query(
    "select change_lifecycle($1,1,'Published','Tentative','Not completed')",
    [e.id],
  );
  expect(
    await query(
      "select snapshot->>'completion' as outcome from events_history where parent_id=$1 and version=2",
      [e.id],
    ),
  ).toEqual([{ outcome: "Not completed" }]);
  await expect(
    query("select change_lifecycle($1,2,'Draft','Confirmed','Completed')", [
      e.id,
    ]),
  ).rejects.toThrow();
  expect(await query("select version from events where id=$1", [e.id])).toEqual(
    [{ version: 2 }],
  );
  const [c] = await query(
    "insert into record_categories(org,name) values($1,'Fictional notes') returning id",
    [org],
  );
  const [r] = await query(
    "select create_admin_record($1,'First','Original text',null) id",
    [c.id],
  );
  await query("select change_admin_record($1,1,'Save','Revised','Updated')", [
    r.id,
  ]);
  await query("select restore_record_revision($1,2,1)", [r.id]);
  expect(
    await query("select title,version,state from admin_records where id=$1", [
      r.id,
    ]),
  ).toEqual([{ title: "First", version: 3, state: "Draft" }]);
  expect(
    await query(
      "select version from admin_records_history where parent_id=$1",
      [r.id],
    ),
  ).toHaveLength(3);
});
it("uses branch-local dates for weekly choices, annual leap days and bounded end dates", async () => {
  await user(admin);
  const patch = {
    branch,
    title: "Fictional recurring meeting",
    starts: "2028-02-29T04:30:00Z",
    ends: "2028-02-29T05:30:00Z",
  };
  async function dates(freq, step, days, count, until) {
    const [s] = await query(
      "select create_event_series($1::jsonb,$2,$3,$4,$5,$6) id",
      [JSON.stringify(patch), freq, step, days, count, until],
    );
    return (
      await query(
        "select to_char(starts at time zone 'UTC','YYYY-MM-DD') as d from events where series_id=$1 order by starts",
        [s.id],
      )
    ).map((x) => x.d);
  }
  expect(await dates("Yearly", 1, [], 2, null)).toEqual([
    "2028-02-29",
    "2032-02-29",
  ]);
  expect(await dates("Weekly", 2, [2, 4], 10, "2028-03-15")).toEqual([
    "2028-02-29",
    "2028-03-02",
    "2028-03-14",
  ]);
  expect(await dates("Daily", 2, [], 4, "2028-03-02")).toEqual([
    "2028-02-29",
    "2028-03-02",
  ]);
  await expect(dates("Daily", 1, [], 105, null)).rejects.toThrow(
    /Invalid recurrence/,
  );
});

it("isolates self-owned tasks and restricts management writes to versioned operations", async () => {
  await pg.exec("reset role");
  const staff = { id: crypto.randomUUID() };
  await query("insert into auth.users values($1)", [staff.id]);
  await query("insert into auth.sessions values($1,$1,now())", [staff.id]);
  await query(
    "insert into profiles(id,org,username,display_name,role) values($1,$2,'personal.staff','Personal staff','member')",
    [staff.id, org],
  );
  await user(staff.id);
  const [t] = await query(
    "insert into tasks(org,branch,title,due,personal,assignee) values($1,$2,'Personal appointment',now()+interval '2 days',true,$3) returning id",
    [org, branch, staff.id],
  );
  await query('select edit_task($1,1,\'{"description":"My note"}\')', [t.id]);
  await expect(
    query("select * from review_permissions($1,null)", [staff.id]),
  ).rejects.toThrow();
  await user(admin);
  expect(await query("select id from tasks where id=$1", [t.id])).toEqual([]);
  expect(
    await query("select version from tasks_history where parent_id=$1", [t.id]),
  ).toEqual([]);
  await expect(
    query("update branches set description='Unversioned' where id=$1", [
      branch,
    ]),
  ).rejects.toThrow(/permission/);
  expect(
    await query(
      "select allowed from review_permissions($1,$2) where code='event.update'",
      [staff.id, branch],
    ),
  ).toEqual([{ allowed: false }]);
});

it("queues a published revision once and rechecks access when downloading", async () => {
  await user(admin);
  const [category] = await query(
    "insert into record_categories(org,name,requires_review) values($1,'Demo exports',false) returning id",
    [org],
  );
  const [record] = await query(
    "select create_admin_record($1,'Fictional report','Example',null) id",
    [category.id],
  );
  const request = (version) =>
    query("select request_document($1,$2,'pdf') id", [record.id, version]);
  await expect(request(1)).rejects.toThrow(/unavailable/);
  await query("select change_admin_record($1,1,'Publish')", [record.id]);
  const [job] = await request(2);
  expect(await request(2)).toEqual([job]);
  await pg.exec("reset role; set role service_role");
  const [{ payload }] = await query("select claim_document() payload");
  expect(payload.title).toBe("Fictional report");
  await query("select finish_document($1,$2,'YWJj')", [job.id, payload.lease]);
  const download = () =>
    query("select download_document($1) content", [job.id]);
  await user(outsider);
  await expect(download()).rejects.toThrow(/unavailable/);
  await user(admin);
  expect(await download()).toEqual([{ content: "YWJj" }]);
  await query("select change_admin_record($1,2,'Archive')", [record.id]);
  await expect(download()).rejects.toThrow(/unavailable/);
});
it("uses two local days, including early and overnight events without a row cap", async () => {
  await user(admin);
  const [{ token }] = await query("select pair_widget() token");
  await query(
    `with days as (select (now() at time zone timezone)::date d,timezone z from organizations where id=$1)
 insert into events(org,branch,title,starts,ends,visibility,all_day)
 select $1,$2,'Agenda fixture '||i,(d+i*interval '1 hour') at time zone z,(d+i*interval '1 hour'+interval '2 hours') at time zone z,'Organization',false
 from days,unnest(array[-2,-1,0,1,2,3,4,23,47,48]) i`,
    [org, branch],
  );
  await pg.exec("reset role;set role service_role");
  const [{ agenda }] = await query("select widget_agenda($1) agenda", [token]);
  expect(
    agenda.events
      .filter((e) => e.title.startsWith("Agenda fixture"))
      .map((e) => e.title),
  ).toEqual([-1, 0, 1, 2, 3, 4, 23, 47].map((i) => "Agenda fixture " + i));
});
it("limits staff writes, reconciles selected viewers and archives with version checks", async () => {
  await pg.exec("reset role");
  const staff = crypto.randomUUID();
  await query(
    "insert into auth.sessions values($1,$1,now()) on conflict do nothing",
    [viewer],
  );
  await query("insert into auth.users values($1)", [staff]);
  await query("insert into auth.sessions values($1,$1,now())", [staff]);
  await query(
    "insert into profiles(id,org,username,display_name,role) values($1,$2,'fixture.staff','Fictional staff','member')",
    [staff, org],
  );
  await query("insert into memberships values($1,$2,$3)", [org, branch, staff]);
  await user(staff);
  const [e] = await query(
    `insert into events(org,branch,title,starts,ends,visibility,audience,reminders)
 values($1,$2,'Selected fixture',now()+interval '1 day',now()+interval '2 days','Selected users',array[$3::uuid],'{17}') returning id,creator`,
    [org, branch, viewer],
  );
  expect(e.creator).toBe(staff);
  const read = () => query("select id from events where id=$1", [e.id]);
  const edit = (v, p) =>
    query("select edit_event($1,$2,$3)", [e.id, v, JSON.stringify(p)]);
  await user(editor);
  expect(await read()).toHaveLength(0);
  await user(viewer);
  expect(await read()).toHaveLength(1);
  await expect(edit(1, { archived: true })).rejects.toThrow();
  await user(staff);
  await expect(edit(1, { reminders: [1441] })).rejects.toThrow(/past/);
  await expect(edit(1, { priority: "Important" })).rejects.toThrow(
    /permission/,
  );
  for (const [i, minutes] of [5, 120, 0, 17].entries()) {
    await edit(i + 1, { reminders: [minutes] });
    await pg.exec("reset role");
    const active = await query(
      "select person,count(*)::int n from notifications where event_id=$1 and state='Queued' and kind like '%reminder' group by person",
      [e.id],
    );
    expect(active.every((row) => row.n === 1)).toBe(true);
    expect(active.map((r) => r.person).sort()).toEqual(
      [staff, viewer, admin].sort(),
    );
    await user(staff);
  }
  await edit(5, { audience: [editor] });
  await user(viewer);
  expect(await read()).toHaveLength(0);
  await user(staff);
  await expect(edit(5, { archived: true })).rejects.toThrow(/changed/);
  await edit(6, { archived: true });
  await pg.exec("reset role");
  expect(
    await query(
      "select id from notifications where event_id=$1 and state in ('Queued','Dispatch attempted')",
      [e.id],
    ),
  ).toHaveLength(0);
  await user(staff);
  const assign = (person) =>
    query(
      "insert into tasks(org,branch,title,due,assignee) values($1,$2,'Direct assignment',now()+interval '1 day',$3) returning id,creator",
      [org, branch, person],
    );
  await expect(assign(inactive)).rejects.toThrow();
  await expect(assign(outsider)).rejects.toThrow();
  const [t] = await assign(editor);
  expect(t.creator).toBe(staff);
  const task = () => query("select id from tasks where id=$1", [t.id]);
  await user(viewer);
  expect(await task()).toHaveLength(0);
  await user(editor);
  expect(await task()).toHaveLength(1);
  await user(staff);
  await query(
    "select edit_task($1,1,jsonb_build_object('assignee',$2::uuid))",
    [t.id, viewer],
  );
  await user(viewer);
  expect(await task()).toHaveLength(1);
});
it("archives occurrence scopes atomically, excludes them from widgets and preserves legacy values", async () => {
  await user(admin);
  const [e] = await query(
    `insert into events(org,branch,title,starts,ends,visibility,priority,status,reminders)
 values($1,$2,'Historical fixture',now(),now()+interval '1 hour','Private','Urgent','Forecast','{5,15}') returning id`,
    [org, branch],
  );
  await query('select edit_event($1,1,\'{"title":"Updated fixture"}\')', [
    e.id,
  ]);
  expect(
    await query(
      "select status,priority,visibility,reminders from events where id=$1",
      [e.id],
    ),
  ).toEqual([
    {
      status: "Forecast",
      priority: "Urgent",
      visibility: "Private",
      reminders: [5, 15],
    },
  ]);
  const [{ token }] = await query("select pair_widget() token");
  const agenda = async () => {
    await pg.exec("reset role;set role service_role");
    const [{ a }] = await query("select widget_agenda($1) a", [token]);
    await user(admin);
    return a.events.map((v) => v.id);
  };
  expect(await agenda()).toContain(e.id);
  await query("select edit_event($1,2,'{\"archived\":true}')", [e.id]);
  expect(await agenda()).not.toContain(e.id);
  const patch = {
    branch,
    title: "Series test",
    visibility: "Organization",
    starts: "2031-01-10T03:00:00Z",
    ends: "2031-01-10T04:00:00Z",
    reminders: [17],
  };
  const [{ id }] = await query(
    "select create_event_series($1,'Daily',1,'{}',4,null) id",
    [JSON.stringify(patch)],
  );
  const series = () =>
    query("select id,archived from events where series_id=$1 order by starts", [
      id,
    ]);
  const occurrences = await series();
  await query("select edit_event($1,1,'{\"archived\":true}')", [
    occurrences[1].id,
  ]);
  expect((await series()).map((e) => e.archived)).toEqual([
    false,
    true,
    false,
    false,
  ]);
  await query(
    "select edit_event_series($1,'Future',series_versions($1,'Future'),'{\"archived\":true}')",
    [occurrences[2].id],
  );
  expect((await series()).map((e) => e.archived)).toEqual([
    false,
    true,
    true,
    true,
  ]);
  await query(
    "select edit_event_series($1,'Series',series_versions($1,'Series'),'{\"archived\":true}')",
    [occurrences[0].id],
  );
  expect((await series()).every((e) => e.archived)).toBe(true);
  await pg.exec("reset role");
  expect(
    await query(
      "select n.id from notifications n join events e on n.event_id=e.id where e.series_id=$1 and n.state='Queued'",
      [id],
    ),
  ).toHaveLength(0);
});
it("rehearses the emergency reversal without changing historical records or audience pairs", async () => {
  await pg.exec("reset role");
  const parity = await readFile(
    "docs/v2/architecture/migration_parity.sql",
    "utf8",
  );
  const snapshot = async () => (await pg.exec(parity)).map((r) => r.rows);
  const before = await snapshot();
  await pg.exec("begin");
  try {
    await pg.exec(await readFile("docs/V2.2_ROLLBACK.sql", "utf8"));
    expect(await snapshot()).toEqual(before);
  } finally {
    await pg.exec("rollback");
  }
});

it("restricts daily formats to the organization admin and validates placeholders", async () => {
  await user(admin);
  const [o] = await query("select version from organizations where id=$1", [org]);
  const save = (patch) => query("select edit_organization($1,$2,$3)", [org, o.version, JSON.stringify(patch)]);
  const format = {daily_format: "Brief {date}\n{events}", daily_event_format: "{number}. {title}"};
  for (const actor of [viewer, outsider]) {
    await user(actor);
    await expect(save(format)).rejects.toThrow(/unavailable/);
  }
  await user(admin);
  await expect(save({daily_format: "{events}{events}"})).rejects.toThrow(/check constraint/);
  await expect(save({daily_event_format: "{time}"})).rejects.toThrow(/check constraint/);
  await save(format);
  expect(await query("select daily_format,daily_event_format from organizations where id=$1", [org])).toEqual([format]);
});
