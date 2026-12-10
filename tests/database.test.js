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
  for (const f of (await readdir("supabase/migrations")).sort())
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
});
afterAll(() => pg.close());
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
  await query("select edit_task($1,1,'{\"description\":\"Notes\"}')", [t.id]);
  expect(await pending()).toEqual(original);
  await query("select edit_task(id,version,jsonb_build_object('due',due+interval '2 hours')) from tasks where id=$1", [
    t.id,
  ]);
  const next = await pending();
  expect(next).toHaveLength(3);
  expect(next.find((n) => n.kind === "New task assigned")).toEqual(
    original.find((n) => n.kind === "New task assigned"),
  );
  await query("select edit_task($1,3,'{\"status\":\"Completed\"}')", [t.id]);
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
  expect(await query("select inbox_unread()::int as count")).toEqual([{ count: 0 }]);
  await pg.exec("reset role");
  const unread = await query(
    "select dedup from notifications where dedup like 'inbox-review-%' and read_at is null order by dedup",
  );
  expect(unread.map((row) => row.dedup)).toEqual(["inbox-review-502", "inbox-review-503"]);
});

it("serializes task edits and rejects stale changes without changing receipts", async () => {
  await user(admin);
  const [task] = await query("insert into tasks(org,branch,title,due,assignee) values($1,$2,'Version check',now()+interval '2 days',$3) returning id", [org, branch, editor]);
  const edit = (version, patch) => query("select edit_task($1,$2,$3::jsonb)", [task.id, version, JSON.stringify(patch)]);
  await edit(1, {title: "First edit"});
  await expect(edit(1, {status: "Completed"})).rejects.toThrow(/changed/);
  await expect(edit(2, {branch: foreignBranch})).rejects.toThrow(/Invalid task/);
  await expect(edit(2, {due: "yesterday"})).rejects.toThrow(/Deadline/);
  await expect(query("update tasks set title='Direct' where id=$1", [task.id])).rejects.toThrow(/permission/);
  await user(outsider);
  await expect(edit(2, {title: "Outside"})).rejects.toThrow(/unavailable/);
  await user(admin);
  expect(await query("select title,status,version from tasks where id=$1", [task.id])).toEqual([{title:"First edit",status:"Pending",version:2}]);
});

it("keeps enrollment reachable while denying unverified privileged sessions under tenant policy", async () => {
  await pg.exec("reset role");
  await query("update organizations set privileged_mfa_required=true where id=$1", [org]);
  try {
    await user(admin);
    expect(await query("select privileged_mfa_required() as required")).toEqual([{required:true}]);
    expect(await query("select id from organizations")).toEqual([]);
    await user(editor);
    expect(await query("select privileged_mfa_required() as required")).toEqual([{required:false}]);
    expect(await query("select id from organizations")).toEqual([{id:org}]);
  } finally {
    await pg.exec("reset role");
    await query("update organizations set privileged_mfa_required=false where id=$1", [org]);
  }
});

it("rejects new viewer write grants and preserves the original role on failure", async () => {
  await pg.exec("reset role");
  await expect(query("update profiles set permissions=array['user.manage'] where id=$1",[viewer])).rejects.toThrow(/Viewers/);
  expect(await query("select permissions from profiles where id=$1",[viewer])).toEqual([{permissions:[]}]);
});

it("rejects non-finite dates and prevents linking a task to an unreadable event", async () => {
  await user(editor);
  await expect(query("insert into tasks(org,branch,title,due) values($1,$2,'Date check','infinity')", [org,branch])).rejects.toThrow(/finite/);
  await expect(query("insert into tasks(org,branch,title,due,event_id) values($1,$2,'Link check',now()+interval '1 hour',$3)", [org,branch,privateEvent])).rejects.toThrow(/Linked event unavailable/);
});
