import MessageSettings from "./admin/MessageSettings";
import Dashboard from "./Dashboard";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { DateTime } from "luxon";
import Sessions from "./Sessions";
import CalendarWidget from "./CalendarWidget";
import InstallApp from "./InstallApp";
import Organizations from "./Organizations";
import EventArchive from "./admin/EventArchive";
import Report from "./Report";
import { AddButton, Field, Modal, Empty } from "./common";
import {
  db,
  rows,
  stamp,
  utc,
  local,
  admin,
  capability,
  api,
  staffBranch,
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
function NewPassword() {
  const [visible, setVisible] = useState(false);
  return (
    <>
      <Field name="New password (12 characters minimum)">
        <input
          type={visible ? "text" : "password"}
          name="password"
          autoComplete="new-password"
          autoCapitalize="none"
          spellCheck={false}
          minLength={12}
          maxLength={128}
          required
        />
      </Field>
      <label>
        <input
          type="checkbox"
          checked={visible}
          onChange={(event) => setVisible(event.target.checked)}
        />{" "}
        Show password
      </label>
    </>
  );
}

export default function Operations({ w, page, refresh, open }: Props) {
  const [params] = useState(() => new URLSearchParams(location.search));
  const [slot, setSlot] = useState(() => params.get("slot"));
  const [modal, setModal] = useState(
      page === "Tasks" &&
        w.me.role !== "viewer" &&
        new URLSearchParams(location.search).has("create")
        ? "Task"
        : "",
    ),
    [error, err] = useState(""),
    [mineOnly, setMineOnly] = useState(true),
    [id, select] = useState(""),
    [accountRole, setAccountRole] = useState("member"),
    [baseVersion, setBaseVersion] = useState<number>(),
    [taskVersion, setTaskVersion] = useState<number>(),
    [busy, wait] = useState(false);
  useEffect(() => {
    if (page === "Tasks" && params.has("create")) {
      const url = new URL(location.href);
      url.searchParams.delete("create");
      url.searchParams.delete("slot");
      window.history.replaceState(history.state, "", url);
    }
  }, [page, params]);
  const task = w.tasks.find((t) => t.id === id);
  const person = w.people.find((x) => x.id === id),
    branch = w.branches.find((x) => x.id === id),
    zone = w.org.timezone;
  const submitting = useRef(false);
  async function act(fn: () => Promise<unknown>) {
    if (submitting.current) return;
    submitting.current = true;
    wait(true);
    err("");
    try {
      await fn();
      refresh();
      setModal("");
    } catch (x) {
      err((x as Error).message);
    } finally {
      submitting.current = false;
      wait(false);
    }
  }
  function form(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget),
      v = (k: string) => String(f.get(k) || "");
    void act(async () => {
      if (modal === "Task") {
        const patch = {
          title: v("title").trim(),
          description: v("description"),
          due: utc(v("due"), zone),
          assignee: task?.personal ? w.me.id : v("person"),
        };
        if (!patch.title || !patch.assignee)
          throw Error("Enter a title and choose an active recipient.");
        if (id)
          return rows(
            db.rpc("edit_task", {
              item: id,
              expected_version: taskVersion,
              patch,
            }),
          );
        const branch = staffBranch(w, "task.create");
        if (!branch)
          throw Error("Ask an administrator to add you to an active branch.");
        await rows(
          db.from("tasks").insert({
            ...patch,
            starts: null,
            org: w.me.org,
            branch,
            personal: patch.assignee === w.me.id,
          }),
        );
        setMineOnly(patch.assignee === w.me.id);
        return;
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
            ? db.rpc("edit_branch", {
                item: id,
                expected_version: baseVersion,
                patch: body,
              })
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
            expected_version: baseVersion,
            position_name: v("designation"),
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
        if (v("daily_format").split("{events}").length !== 2)
          throw Error(
            "Daily message format must include {events} exactly once.",
          );
        if (!v("daily_event_format").includes("{title}"))
          throw Error("Event line format must include {title}.");
        if (!DateTime.now().setZone(v("zone")).isValid)
          throw Error("Enter a valid IANA timezone.");
        return rows(
          db.rpc("edit_organization", {
            item: w.org.id,
            expected_version: baseVersion,
            patch: {
              name: v("name"),
              timezone: v("zone"),
              color: v("color"),
              logo: v("logo"),
              default_visibility: v("def_visibility"),
              offline_minutes: Number(v("offline_minutes")),
              retention_days: Number(v("retention")),
              daily_format: v("daily_format").replace(/\r\n/g, "\n"),
              daily_event_format: v("daily_event_format").replace(
                /\r\n/g,
                "\n",
              ),
              event_months: Number(v("event_months")),
              cancelled_days: Number(v("cancelled_days")),
              default_reminders: multi(f, "reminders").map(Number),
            },
          }),
        );
      }
    });
  }
  function launch(m: string, key = "") {
    setSlot(null);
    select(key);
    setBaseVersion(
      m === "Account"
        ? w.people.find((p) => p.id === key)?.version
        : m === "Branch"
          ? w.branches.find((b) => b.id === key)?.version
          : w.org.version,
    );
    if (m === "Account")
      setAccountRole(w.people.find((p) => p.id === key)?.role || "member");
    setTaskVersion(
      m === "Task" ? w.tasks.find((t) => t.id === key)?.version : undefined,
    );
    setModal(m);
    err("");
  }
  const users = w.people.filter((p) => p.active),
    mine = w.notices.slice(0, 50);
  const unread = mine
    .filter((n) => !n.read_at)
    .map((n) => n.id)
    .join(",");
  useEffect(() => {
    if (!unread || page !== "Notifications") return;
    let active = true;
    void rows(db.rpc("read_event_page", { items: unread.split(",") }))
      .then(() => {
        if (active) refresh();
      })
      .catch(() => {
        if (active) err("Could not mark notifications as read.");
      });
    return () => {
      active = false;
    };
  }, [unread, page, refresh]);
  const name = (key: string) =>
    w.people.find((p) => p.id === key)?.display_name || "Unavailable";
  const list = w.tasks.filter((t) =>
    mineOnly
      ? t.assignee === w.me.id ||
        (!t.assignee &&
          w.members.some((m) => m.person === w.me.id && m.branch === t.branch))
      : t.creator === w.me.id,
  );
  const dayLabel = (iso: string) => {
    const day = DateTime.fromISO(iso, { zone }),
      today = DateTime.now().setZone(zone);
    return day.hasSame(today, "day")
      ? "Today"
      : day.hasSame(today.minus({ days: 1 }), "day")
        ? "Yesterday"
        : day.toFormat("dd LLL yyyy");
  };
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
          {w.me.role !== "viewer" && (
            <AddButton label="Add task" onClick={() => launch("Task")} />
          )}
          <div className="toolbar">
            <button aria-pressed={mineOnly} onClick={() => setMineOnly(true)}>
              Assigned to me
            </button>
            <button aria-pressed={!mineOnly} onClick={() => setMineOnly(false)}>
              Assigned by me
            </button>
          </div>
          {!list.length && <Empty>No tasks in this list.</Empty>}
          {list.map((t) => (
            <article key={t.id}>
              <div>
                <strong>{t.title}</strong>
                <small>
                  Assigned by {name(t.creator)} · Assigned to{" "}
                  {t.assignee ? name(t.assignee) : "Branch"}
                </small>
                <p className="preserve">{t.description}</p>
                <small>
                  Deadline {stamp(t.due, zone)} · <b>{taskStatus(t)}</b>
                </small>
              </div>
              {w.me.role !== "viewer" &&
                t.assignee &&
                (t.creator === w.me.id ||
                  admin(w.me) ||
                  capability(w, "task.update", t.branch) ||
                  (w.me.role === "editor" &&
                    w.members.some(
                      (m) => m.branch === t.branch && m.person === w.me.id,
                    ))) && (
                  <button onClick={() => launch("Task", t.id)}>
                    Edit task
                  </button>
                )}
              {w.me.role !== "viewer" &&
                (admin(w.me) || t.assignee === w.me.id || !t.assignee) &&
                !["Completed", "Cancelled"].includes(t.status) && (
                  <button
                    onClick={() =>
                      void act(() =>
                        rows(
                          db.rpc("edit_task", {
                            item: t.id,
                            expected_version: t.version,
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
          {!mine.length && <Empty>No event notifications yet.</Empty>}
          {mine.map((n, i) => {
            const e = n.events,
              inactive =
                e.archived ||
                e.status === "Cancelled" ||
                n.kind === "Event cancelled";
            return (
              <section key={n.id}>
                {(!i ||
                  dayLabel(mine[i - 1].events.starts) !==
                    dayLabel(e.starts)) && <h2>{dayLabel(e.starts)}</h2>}
                <button
                  className="notice-row"
                  disabled={inactive}
                  onClick={() => open(e)}
                >
                  <strong>{e.title}</strong>
                  <span>
                    Event · {stamp(e.starts, zone)} – {stamp(e.ends, zone)}
                  </span>
                  <small>
                    {inactive
                      ? "Cancelled"
                      : n.kind.includes("reminder")
                        ? "Reminder"
                        : n.kind}
                  </small>
                </button>
              </section>
            );
          })}
        </>
      )}
      {page === "Organization" && (
        <>
          {w.me.role === "super" && <Organizations w={w} />}{" "}
          {admin(w.me) && (
            <article>
              <strong>{w.org.name}</strong>
              <button onClick={() => launch("Organization")}>
                Organization settings
              </button>
            </article>
          )}
          {admin(w.me) && <EventArchive org={w.org} />}
        </>
      )}
      {page === "Settings" && (
        <>
          <Sessions zone={zone} />
          <InstallApp />
          <CalendarWidget />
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
        <Modal
          title={modal === "Task" ? (id ? "Edit task" : "Assign Task") : modal}
          close={() => setModal("")}
        >
          <form onSubmit={form}>
            {error && <p role="alert">{error}</p>}
            {modal === "Task" && (
              <>
                <Field name="Assign to">
                  <select
                    name="person"
                    required
                    disabled={task?.personal}
                    defaultValue={task?.assignee || ""}
                  >
                    <option value="">Select a user</option>
                    {users.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name} ({p.username})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field name="Title">
                  <input
                    name="title"
                    required
                    maxLength={180}
                    defaultValue={task?.title}
                  />
                </Field>
                <Field name="Description">
                  <textarea
                    name="description"
                    defaultValue={task?.description}
                  />
                </Field>
                <Field name="Deadline">
                  <input
                    name="due"
                    type="datetime-local"
                    required
                    defaultValue={
                      task
                        ? local(task.due, zone)
                        : slot
                          ? slot.length === 10
                            ? slot + "T09:00"
                            : local(slot, zone)
                          : ""
                    }
                  />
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
                {id && (
                  <Field name="Designation">
                    <input
                      name="designation"
                      maxLength={120}
                      defaultValue={person?.designation || ""}
                    />
                  </Field>
                )}
                <Field name="Display name">
                  <input
                    name="name"
                    defaultValue={person?.display_name}
                    required
                  />
                </Field>
                <Field name="Role">
                  <select
                    name="role"
                    value={accountRole}
                    onChange={(e) => setAccountRole(e.target.value)}
                  >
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
                      ]
                        .filter(
                          (r) =>
                            accountRole !== "viewer" ||
                            [
                              "audit.view",
                              "report.view",
                              "report.export",
                            ].includes(r),
                        )
                        .map((s) => (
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
            {modal === "Change password" && (
              <p>
                Forgot your current password? While signed in, you can set a new
                one here. For security, UEMS can’t display previous passwords.
              </p>
            )}
            {(["Reset password", "Change password"].includes(modal) ||
              (modal === "Account" && !id)) && <NewPassword />}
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
                <MessageSettings org={w.org} />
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
                <Field name="Months before event deletion review (1–12)">
                  <input
                    type="number"
                    min="1"
                    max="12"
                    name="event_months"
                    required
                    defaultValue={w.org.event_months}
                  />
                </Field>
                <Field name="Automatically delete cancelled events after (days)">
                  <input
                    type="number"
                    min="7"
                    name="cancelled_days"
                    required
                    defaultValue={w.org.cancelled_days}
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
                {busy
                  ? "Saving…"
                  : modal === "Task" && !id
                    ? "Assign Task"
                    : "Save"}
              </button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}
