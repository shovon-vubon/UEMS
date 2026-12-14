import History from "./admin/History";
import Dashboard from "./Dashboard";
import { useState, type FormEvent } from "react";
import { DateTime } from "luxon";
import Sessions from "./Sessions";
import WidgetPair from "./WidgetPair";
import Organizations from "./Organizations";
import Report from "./Report";
import Mfa from "./Mfa";
import { Field, Modal, Empty } from "./common";
import {
  db,
  rows,
  stamp,
  utc,
  local,
  admin,
  capability,
  api,
  priorities,
  taskStatus,
  type Workspace,
  type EventRow,
} from "./data";
type Props = {
  w: Workspace;
  page: string;
  refresh: () => void;
  open: (e: EventRow) => void;
};
const multi = (f: FormData, k: string) => f.getAll(k).map(String);
export default function Operations({ w, page, refresh, open }: Props) {
  const params = new URLSearchParams(location.search);
  const [slot, setSlot] = useState(() => params.get("slot"));
  const [modal, setModal] = useState(
      page === "Tasks" && new URLSearchParams(location.search).has("create")
        ? "Task"
        : "",
    ),
    [error, err] = useState(""),
    [filter, choose] = useState("All"),
    [id, select] = useState(""),
    [accountRole, setAccountRole] = useState("member"),
    [baseVersion, setBaseVersion] = useState<number>(),
    [personalTask,setPersonalTask]=useState(params.get("create") === "personal" && w.v2),
    [taskVersion, setTaskVersion] = useState<number>(),
    [busy, wait] = useState(false);
  const task = w.tasks.find((t) => t.id === id);
  const person = w.people.find((x) => x.id === id),
    branch = w.branches.find((x) => x.id === id),
    zone = w.org.timezone;
  async function act(fn: () => Promise<unknown>) {
    wait(true);
    err("");
    try {
      await fn();
      refresh();
      setModal("");
    } catch (x) {
      err((x as Error).message);
    } finally {
      wait(false);
    }
  }
  function form(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget),
      v = (k: string) => String(f.get(k) || "");
    void act(async () => {
      if (modal === "Announcement")
        return rows(db.rpc("announce", { message: v("message") }));
      if (modal === "Task") {
        const patch = {
          title: v("title"),
          description: v("description"),
          starts: v("starts") ? utc(v("starts"), zone) : null,
          due: utc(v("due"), zone),
          assignee: personalTask ? w.me.id : v("person") || null,
          event_id: v("event") || null,
          priority: v("priority"),
          status: v("task_status"),
          reminder_minutes: Number(v("minutes")),
        };
        return rows(
          id
            ? db.rpc("edit_task", { item: id, expected_version: taskVersion, patch })
            : db
                .from("tasks")
                .insert({ ...patch, personal:personalTask, org: w.me.org, branch: v("branch") }),
        );
      }
      if (modal === "Branch") {
        const body = {
          name: v("name"),
          color: v("color"),
          description: v("description"),
          manager: v("manager") || null,
          short_name: v("short_name"),
          active: f.has("active"),
        };
        return rows(
          id
            ? db.rpc("edit_branch",{item:id,expected_version:baseVersion,patch:body})
            : db.from("branches").insert({ ...body, org: w.me.org }),
        );
      }
      if (modal === "Account") {
        const data = {
          username: v("username"),
          display_name: v("name"),
          password: v("password"),
          role: v("role"),
          branches: multi(f, "branches"),
          permissions: multi(f, "permissions"),
        };
        if (!id) return api("accounts", data);
        return rows(
          db.rpc("edit_membership", {
            expected_version:baseVersion, position_name:v("designation"),
            person_id: id,
            full_name: data.display_name,
            account_role: data.role,
            is_active: f.has("active"),
            rights: data.permissions,
            branch_ids: data.branches,
          }),
        );
      }
      if (modal === "Reset password")
        return api("reset", { id, password: v("password") });
      if (modal === "Change password") {
        const r = await db.auth.updateUser({ password: v("password") });
        if (r.error) throw r.error;
        return;
      }
      if (modal === "Organization") {
        if (!DateTime.now().setZone(v("zone")).isValid)
          throw Error("Enter a valid IANA timezone.");
        return rows(
          db.rpc("edit_organization",{item:w.org.id,expected_version:baseVersion,patch:{
              name: v("name"),
              timezone: v("zone"),
              color: v("color"),
              logo: v("logo"),
              default_visibility: v("def_visibility"),
              offline_minutes: Number(v("offline_minutes")),
              retention_days: Number(v("retention")),
              default_reminders: multi(f, "reminders").map(Number),
            }}),
        );
      }
    });
  }
  function launch(m: string, key = "", personal=false) {
    setSlot(null);
    select(key);
    setPersonalTask(personal || !!w.tasks.find(t=>t.id===key)?.personal);
    setBaseVersion(m==="Account"?w.people.find(p=>p.id===key)?.version:m==="Branch"?w.branches.find(b=>b.id===key)?.version:w.org.version);
    if (m === "Account") setAccountRole(w.people.find((p) => p.id === key)?.role || "member");
    setTaskVersion(m === "Task" ? w.tasks.find((t) => t.id === key)?.version : undefined);
    setModal(m);
    err("");
  }
  const users = w.people.filter((p) => p.active),
    mine = w.notices.slice(0, 50).filter(
      (n) => n.person === w.me.id && Date.parse(n.due) <= Date.now(),
    ),
    today = DateTime.now().setZone(zone).toISODate();
  const [search, find] = useState(""),
    [assignee, assignFilter] = useState("");
  const list = w.tasks
    .filter(
      (t) =>
        filter === "All" ||
        (filter === "My tasks" && t.assignee === w.me.id) ||
        (filter === "Assigned by me" && t.creator === w.me.id) ||
        (filter === "Branch tasks" && !t.assignee) ||
        (filter === "Today" &&
          DateTime.fromISO(t.due, { zone }).toISODate() === today) ||
        (filter === "Upcoming" && Date.parse(t.due) > Date.now()) ||
        taskStatus(t) === filter,
    )
    .filter(
      (t) =>
        (!assignee || t.assignee === assignee) &&
        (t.title + " " + t.description)
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  async function enablePush() {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      throw Error("This browser does not support Web Push.");
    if ((await Notification.requestPermission()) !== "granted")
      throw Error("Enable notifications in device settings.");
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: import.meta.env.VITE_VAPID_PUBLIC_KEY,
      }));
    const j = sub.toJSON();
    const existing = await rows(
      db
        .from("push_devices")
        .select("id")
        .eq("endpoint", j.endpoint!)
        .maybeSingle(),
    );
    if (!existing)
      await rows(
        db
          .from("push_devices")
          .insert({ org: w.me.org, endpoint: j.endpoint, ...j.keys }),
      );
  }
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {page === "Tasks" && (
        <>
          <div className="toolbar">
            <input
              aria-label="Search tasks"
              placeholder="Search tasks"
              value={search}
              onChange={(e) => find(e.target.value)}
            />
            <select
              aria-label="Filter assignee"
              value={assignee}
              onChange={(e) => assignFilter(e.target.value)}
            >
              <option value="">All assignees</option>
              {users.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
            </select>
            <select
              aria-label="Task list"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              {[
                "All",
                "My tasks",
                "Assigned by me",
                "Branch tasks",
                "Today",
                "Upcoming",
                "Overdue",
                "Completed",
              ].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {(admin(w.me) ||
              w.me.role === "editor" ||
              capability(w,"task.create")) && (
              <button onClick={() => launch("Task")}>Assign task</button>
            )}
          </div>
          {w.v2 && w.me.role!=="viewer" && <button onClick={()=>launch("Task","",true)}>New personal task</button>}
          {!list.length && <Empty>No tasks in this list.</Empty>}
          {list.map((t) => (
            <article key={t.id}>
              <div>
                <strong>{t.title}</strong>
                <small>
                  {stamp(t.due, zone)} · {t.priority} · {taskStatus(t)}
                </small>
                <small>
                  Created by {w.people.find((p) => p.id === t.creator)?.display_name || "Unknown user"}
                  {" ? "}Assigned to {t.assignee
                    ? w.people.find((p) => p.id === t.assignee)?.display_name || "Unknown user"
                    : w.branches.find((b) => b.id === t.branch)?.name || "Branch"}
                </small>
                {t.personal && <small>Personal task</small>}
                {t.description}
                {w.v2 && t.creator===w.me.id && <History domain="tasks" id={t.id} version={t.version}/>}
              </div>
              {((t.personal && t.creator===w.me.id) || admin(w.me) ||
                ((w.me.role === "editor" ||
                  capability(w,"task.update",t.branch)) &&
                  w.members.some(
                    (m) => m.person === w.me.id && m.branch === t.branch,
                  ))) && (
                <button onClick={() => launch("Task", t.id)}>Edit task</button>
              )}
              {w.me.role !== "viewer" &&
                (admin(w.me) || t.assignee === w.me.id || !t.assignee) &&
                !["Completed", "Cancelled"].includes(t.status) && (
                  <button
                    onClick={() =>
                      void act(() =>
                        rows(
                          db.rpc("edit_task", {
                            item: t.id, expected_version: t.version,
                            patch: { status: "Completed" },
                          }),
                        ),
                      )
                    }
                  >
                    Complete
                  </button>
                )}
            </article>
          ))}
        </>
      )}
      {page === "Branches" && (
        <>
          <button onClick={() => launch("Branch")}>Create branch</button>
          {w.branches.map((b) => (
            <article key={b.id}>
              <div>
                <i style={{ background: b.color }} /> <strong>{b.name}</strong>
                <small>
                  {b.active ? "Active" : "Inactive"} ·{" "}
                  {w.members.filter((m) => m.branch === b.id).length} members
                </small>
              </div>
              <button onClick={() => launch("Branch", b.id)}>Edit</button>
            </article>
          ))}
        </>
      )}
      {page === "User Management" && (
        <>
          <button onClick={() => launch("Account")}>Create user</button>
          {w.people.map((p) => (
            <article key={p.id}>
              <div>
                <strong>{p.display_name}</strong>
                <small>
                  {p.username} · {p.role} · {p.active ? "Active" : "Inactive"}
                </small>
              </div>
              {p.id !== w.me.id &&
                p.role !== "super" &&
                (admin(w.me) ||
                  (["viewer", "member"].includes(p.role) &&
                    !p.permissions.length)) && (
                  <div>
                    <button onClick={() => launch("Account", p.id)}>
                      Manage
                    </button>{" "}
                    <button onClick={() => launch("Reset password", p.id)}>
                      Reset password
                    </button>
                  </div>
                )}
            </article>
          ))}
        </>
      )}
      {page === "Notifications" && (
        <>
          {admin(w.me) && (
            <button onClick={() => launch("Announcement")}>
              New announcement
            </button>
          )}
          <div className="toolbar">
            <select
              aria-label="Notification filter"
              onChange={(e) => choose(e.target.value)}
            >
              {["All", "Unread", "Important"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <button
              onClick={() =>
                void act(()=>rows(db.rpc("read_inbox")))
              }
            >
              Mark all read
            </button>
          </div>
          {!mine.length && <Empty>Your notification inbox is empty.</Empty>}
          {mine
            .filter(
              (n) =>
                filter === "All" ||
                (filter === "Unread" && !n.read_at) ||
                (filter === "Important" && /Important|Urgent/.test(n.kind)),
            )
            .map((n, i, group) => (
              <section key={n.id}>
                {(!i ||
                  local(n.due, zone).slice(0, 10) !==
                    local(group[i - 1].due, zone).slice(0, 10)) && (
                  <h3>
                    {DateTime.fromISO(n.due, { zone }).toFormat("cccc, d LLLL")}
                  </h3>
                )}
                <article>
                  <div>
                    <strong>{n.kind}</strong>
                    <small>
                      {stamp(n.due, zone)} ·{" "}
                      {n.acknowledged_at
                        ? "Acknowledged"
                        : n.read_at
                          ? "Read"
                          : "Unread"}
                    </small>
                  </div>
                  <div>
                    <button
                      onClick={() =>
                        void act(() =>
                          rows(
                            db.rpc("notification_action", {
                              item: n.id,
                              operation: n.read_at ? "Unread" : "Read",
                            }),
                          ),
                        )
                      }
                    >
                      {n.read_at ? "Mark unread" : "Mark read"}
                    </button>{" "}
                    <button
                      onClick={() =>
                        void act(() =>
                          rows(
                            db.rpc("notification_action", {
                              item: n.id,
                              operation: "Snooze",
                            }),
                          ),
                        )
                      }
                    >
                      Snooze 10 min
                    </button>{" "}
                    {w.events.find((e) => n.event_id === e.id) && (
                      <button
                        onClick={() =>
                          open(w.events.find((e) => n.event_id === e.id)!)
                        }
                      >
                        Event details
                      </button>
                    )}{" "}
                    {!n.acknowledged_at && (
                      <button
                        onClick={() =>
                          void act(() =>
                            rows(
                              db.rpc("mark_notification", {
                                item: n.id,
                                ack: true,
                              }),
                            ),
                          )
                        }
                      >
                        Acknowledge
                      </button>
                    )}
                  </div>
                </article>
              </section>
            ))}
        </>
      )}
      {page === "Organization" && <>{w.me.role === "super" && <Organizations w={w}/>}          {admin(w.me) && (
            <article>
              <strong>{w.org.name}</strong>
              <button onClick={() => launch("Organization")}>
                Organization settings
              </button>
            </article>
          )}
</>}
      {page === "Settings" && (
        <>

          <Mfa done={refresh} />
          <Sessions zone={zone} />
          <WidgetPair />
          <article>
            <div>
              <strong>{w.me.display_name}</strong>
              <small>
                {w.me.username} · {w.me.role}
              </small>
            </div>
            <button onClick={() => launch("Change password")}>
              Change password
            </button>
          </article>
          <article>
            <div>
              <strong>Device notifications</strong>
              <small>
                Device settings and network availability affect delivery. Silent
                mode and Do Not Disturb apply.
              </small>
            </div>
            <label>
              <input
                type="checkbox"
                checked={w.me.push_enabled}
                onChange={(e) =>
                  void act(() =>
                    rows(
                      db
                        .from("profiles")
                        .update({ push_enabled: e.target.checked })
                        .eq("id", w.me.id),
                    ),
                  )
                }
              />{" "}
              Receive push
            </label>
            <button onClick={() => void act(enablePush)}>Enable push</button>
            <button
              onClick={() => void act(() => rows(db.rpc("test_notification")))}
            >
              Test notification
            </button>
          </article>
          {w.org.offline_minutes > 0 && (
            <article>
              <div>
                <strong>Offline agenda</strong>
                <small>
                  Save approved event titles and times on this device for{" "}
                  {w.org.offline_minutes} minutes.
                </small>
              </div>
              <label>
                <input
                  type="checkbox"
                  defaultChecked={
                    localStorage.getItem("offline-opt/" + w.me.id) === "yes"
                  }
                  onChange={(e) => {
                    localStorage.setItem(
                      "offline-opt/" + w.me.id,
                      e.target.checked ? "yes" : "no",
                    );
                    refresh();
                  }}
                />{" "}
                Enable
              </label>
            </article>
          )}
          <article>
            <div>
              <strong>Install 11 Inf Div HQ</strong>
              <small>
                Android or desktop · open the browser menu and choose Install
                app. iPhone · in Safari choose Share, then Add to Home Screen.
              </small>
            </div>
          </article>
        </>
      )}
      {page === "Audit Logs" &&
        w.audit.slice(0, 50).map((a) => (
          <article key={a.id}>
            <div>
              <strong>
                {a.action} · {a.entity}
              </strong>
              <small>
                {stamp(a.occurred, zone)} ·{" "}
                {w.people.find((p) => p.id === a.actor)?.display_name ||
                  "System"}
              </small>
            </div>
          </article>
        ))}
      {page === "Dashboard" && <Dashboard revision={w} />}
      {page === "Reports" && <Report w={w} />}
      {modal && (
        <Modal title={modal} close={() => setModal("")}>
          <form onSubmit={form}>
            {error && <p role="alert">{error}</p>}
            {modal === "Announcement" && (
              <Field name="Announcement">
                <input name="message" required maxLength={150} />
              </Field>
            )}
            {modal === "Task" && (
              <>
                <Field name="Task title">
                  <input name="title" defaultValue={task?.title} required />
                </Field>
                <Field name="Description">
                  <textarea
                    name="description"
                    defaultValue={task?.description}
                  />
                </Field>
                <Field name="Branch">
                  <select
                    required
                    name="branch"
                    defaultValue={task?.branch}
                    disabled={!!task}
                  >
                    {w.branches
                      .filter(
                        (b) =>
                          b.active &&
                          (personalTask || admin(w.me) ||
                            w.members.some(
                              (m) => m.person === w.me.id && m.branch === b.id,
                            )),
                      )
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field name="Assignee">
                  <select name="person" disabled={personalTask} defaultValue={personalTask ? w.me.id : task?.assignee || ""}>
                    <option value="">Branch members</option>
                    {users.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field name="Start">
                  <input
                    type="datetime-local"
                    name="starts"
                    defaultValue={task?.starts ? local(task.starts, zone) : ""}
                  />
                </Field>
                <Field name="Due">
                  <input
                    type="datetime-local"
                    name="due"
                    defaultValue={task ? local(task.due, zone) : slot ? (slot.length === 10 ? slot + "T09:00" : local(slot, zone)) : ""}
                    required
                  />
                </Field>
                <Field name="Deadline reminder (minutes before)">
                  <input
                    name="minutes"
                    type="number"
                    min="0"
                    max="525600"
                    defaultValue={task?.reminder_minutes ?? 15}
                  />
                </Field>
                <Field name="Task status">
                  <select name="task_status" defaultValue={task?.status}>
                    {["Pending", "In Progress", "Completed", "Cancelled"].map(
                      (s) => (
                        <option key={s}>{s}</option>
                      ),
                    )}
                  </select>
                </Field>
                <Field name="Priority">
                  <select name="priority" defaultValue={task?.priority}>
                    {priorities.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field name="Linked event">
                  <select name="event" defaultValue={task?.event_id || ""}>
                    <option value="">None</option>
                    {w.events.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.title}
                      </option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            {modal === "Branch" && (
              <>
                <Field name="Branch name">
                  <input name="name" required defaultValue={branch?.name} />
                </Field>
                <Field name="Branch administrator">
                  <select name="manager" defaultValue={branch?.manager || ""}>
                    <option value="">Unassigned</option>
                    {users
                      .filter((p) =>
                        ["editor", "admin", "super"].includes(p.role),
                      )
                      .map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.display_name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field name="Short name">
                  <input
                    name="short_name"
                    defaultValue={
                      (branch as typeof branch & { short_name?: string })
                        ?.short_name
                    }
                  />
                </Field>
                <Field name="Description">
                  <textarea
                    name="description"
                    defaultValue={branch?.description}
                  />
                </Field>
                <Field name="Branch colour">
                  <input
                    type="color"
                    name="color"
                    defaultValue={branch?.color || "#326c55"}
                  />
                </Field>
                <label>
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={branch?.active ?? true}
                  />{" "}
                  Active
                </label>
              </>
            )}
            {modal === "Account" && (
              <>
                {!id && (
                  <>
                    <Field name="Username">
                      <input
                        name="username"
                        required
                        pattern="[a-z0-9_.\-]{3,48}"
                      />
                    </Field>
                  </>
                )}
                {id && <Field name="Designation"><input name="designation" maxLength={120} defaultValue={person?.designation||""}/></Field>}
                <Field name="Display name">
                  <input
                    name="name"
                    defaultValue={person?.display_name}
                    required
                  />
                </Field>
                <Field name="Role">
                  <select name="role" value={accountRole} onChange={(e) => setAccountRole(e.target.value)}>
                    {(admin(w.me)
                      ? ["viewer", "member", "editor", "admin"]
                      : ["viewer", "member"]
                    ).map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field name="Branches">
                  <select
                    multiple
                    name="branches"
                    defaultValue={w.members
                      .filter((m) => m.person === id)
                      .map((m) => m.branch)}
                  >
                    {w.branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </Field>
                {admin(w.me) && (
                  <Field name="Additional permissions">
                    <select
                      name="permissions"
                      multiple
                      defaultValue={person?.permissions}
                    >
                      {[
                        "event.create",
                        "event.update",
                        "event.cancel",
                        "event.delete",
                        "event.publish",
                        "event.mark_important",
                        "task.create",
                        "task.assign",
                        "task.update",
                        "user.manage",
                        "branch.manage",
                        "report.view",
                        "report.export",
                        "audit.view",
                      ].filter((r) => accountRole !== "viewer" || ["audit.view", "report.view", "report.export"].includes(r)).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </Field>
                )}
                {id && (
                  <label>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={person?.active}
                    />{" "}
                    Active
                  </label>
                )}
              </>
            )}
            {(["Reset password", "Change password"].includes(modal) ||
              (modal === "Account" && !id)) && (
              <Field name="New password (12 characters minimum)">
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  minLength={12}
                  maxLength={128}
                  required
                />
              </Field>
            )}
            {modal === "Organization" && (
              <>
                <Field name="Organization name">
                  <input name="name" required defaultValue={w.org.name} />
                </Field>
                <Field name="Timezone">
                  <input name="zone" defaultValue={zone} required />
                </Field>
                <Field name="Primary colour">
                  <input type="color" name="color" defaultValue={w.org.color} />
                </Field>
                <Field name="Logo URL">
                  <input
                    type="url"
                    name="logo"
                    defaultValue={w.org.logo || ""}
                  />
                </Field>
                <Field name="Default event visibility">
                  <select
                    name="def_visibility"
                    defaultValue={w.org.default_visibility}
                  >
                    {["Organization", "Branch", "Private"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
                <Field name="Offline agenda lifetime (minutes, 0 disables)">
                  <input
                    type="number"
                    name="offline_minutes"
                    min="0"
                    max="1440"
                    defaultValue={w.org.offline_minutes}
                  />
                </Field>
                <Field name="Notification retention (days)">
                  <input
                    type="number"
                    min="7"
                    name="retention"
                    required
                    defaultValue={w.org.retention_days}
                  />
                </Field>
                <Field name="Default reminders (minutes)">
                  <select
                    multiple
                    name="reminders"
                    defaultValue={w.org.default_reminders.map(String)}
                  >
                    {[0, 5, 10, 15, 30, 60, 120, 1440, 2880, 10080].map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <footer>
              <button type="button" onClick={() => setModal("")}>
                Close
              </button>
              <button className="primary" disabled={busy}>
                Save
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}
