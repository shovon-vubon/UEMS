import { createClient } from "@supabase/supabase-js";
import { DateTime } from "luxon";
export const configured = Boolean(
  import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY,
);
const storage = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) =>
    (localStorage.getItem("remember") === "yes"
      ? localStorage
      : sessionStorage
    ).setItem(k, v),
  removeItem: (k: string) => {
    localStorage.removeItem(k);
    sessionStorage.removeItem(k);
  },
};
export const db = createClient(
  import.meta.env.VITE_SUPABASE_URL || "http://localhost:54321",
  import.meta.env.VITE_SUPABASE_ANON_KEY || "unconfigured",
  {
    auth: {
      storageKey: "uems.auth",
      storage: typeof window === "undefined" ? undefined : storage,
      persistSession: typeof window !== "undefined",
      detectSessionInUrl: false,
    },
  },
);
export type Person = {
  designation: string | null;
  version: number;
  id: string;
  org: string;
  username: string;
  display_name: string;
  role: string;
  active: boolean;
  permissions: string[];
  push_enabled: boolean;
};
export type Org = {
  version: number;
  id: string;
  name: string;
  color: string;
  timezone: string;
  logo: string;
  default_reminders: number[];
  retention_days: number;
  daily_format: string | null;
  daily_event_format: string | null;
  event_months: number;
  cancelled_days: number;
  offline_minutes: number;
  default_visibility: string;
};
export type Branch = {
  version: number;
  id: string;
  name: string;
  color: string;
  active: boolean;
  manager: string | null;
  short_name: string | null;
  description: string;
};
export type EventRow = {
  id: string;
  org: string;
  branch: string;
  title: string;
  creator: string;
  description: string;
  location: string;
  starts: string;
  ends: string;
  all_day: boolean;
  status: string;
  priority: string;
  visibility: string;
  participants: string[];
  audience: string[];
  selected_branches: string[];
  reminders: number[];
  version: number;
  updated: string;
  modified_by: string;
  archived: boolean;
  series_id: string | null;
  offline_allowed: boolean;
};
export type Task = {
  personal: boolean;
  version: number;
  id: string;
  title: string;
  description: string;
  branch: string;
  creator: string;
  assignee: string;
  event_id: string;
  starts: string;
  reminder_minutes: number;
  due: string;
  status: string;
  priority: string;
};
export type Notice = {
  events: EventRow;
  id: string;
  person: string;
  kind: string;
  due: string;
  state: string;
  event_id: string;
  task_id: string;
  read_at: string;
  acknowledged_at: string;
  attempts: number;
};
export type Audit = {
  id: number;
  actor: string;
  action: string;
  entity: string;
  occurred: string;
};
export type Workspace = {
  scoped: { permission: string; branch: string | null }[];
  v2: boolean;
  me: Person;
  org: Org;
  people: Person[];
  branches: Branch[];
  members: { person: string; branch: string }[];
  events: EventRow[];
  tasks: Task[];
  notices: Notice[];
  unread: number;
  audit: Audit[];
};
export async function rows<T>(
  q: PromiseLike<{
    data: T | null;
    error: { message: string; code?: string } | null;
  }>,
) {
  const { data, error } = await q;
  if (error) {
    if (error.code === "P0001") throw Error(error.message);
    if (error.code === "42501")
      throw Error("You do not have permission for this operation.");
    if (error.code === "PGRST116")
      throw Error("The record is unavailable. Refresh and check your access.");
    if (error.code === "23505")
      throw Error("A matching record already exists.");
    if (error.code?.startsWith("23") || error.code?.startsWith("22"))
      throw Error("Check the values and selected records, then try again.");
    if (!error.code)
      throw Error("Connection unavailable. Reconnect and try again.");
    throw Error(
      "The workspace could not complete the request. Refresh and try again.",
    );
  }
  return data as T;
}
export async function workspace(
  id: string,
  from: string,
  to: string,
  page: string,
  offset: number,
): Promise<Workspace> {
  const me = (await rows(
    db.from("profiles").select("*").eq("id", id).single(),
  )) as Person;
  if (me?.role === "viewer")
    me.permissions = me.permissions.filter((r) =>
      ["audit.view", "report.view", "report.export"].includes(r),
    );
  if (!me?.active) throw Error("Account unavailable.");
  const [
    org,
    people,
    branches,
    members,
    events,
    tasks,
    notices,
    audit,
    unread,
    scopedResult,
  ] = await Promise.all([
    rows(db.from("organizations").select("*").eq("id", me.org).single()),
    rows(db.from("profiles").select("*").order("display_name")),
    rows(db.from("branches").select("*").order("name")),
    rows(db.from("memberships").select("person,branch")),
    rows(
      db
        .from("events")
        .select("*")
        .lt("starts", to)
        .gt("ends", from)
        .order("starts"),
    ),
    rows(db.from("tasks").select("*").order("due")),
    page === "Notifications"
      ? rows(
          db
            .from("notifications")
            .select("*,events!inner(*)")
            .neq("state", "Superseded")
            .eq("person", id)
            .lte("due", new Date().toISOString())
            .order("due", { ascending: false })
            .order("id", { ascending: false })
            .range(offset, offset + 50),
        )
      : [],
    page === "Audit Logs"
      ? rows(
          db
            .from("audit_logs")
            .select("*")
            .order("id", { ascending: false })
            .range(offset, offset + 50),
        )
      : [],
    rows(db.rpc("event_unread")),
    db.rpc("my_scoped_permissions"),
  ]);
  if (scopedResult.error && scopedResult.error.code !== "PGRST202")
    throw Error("Permission review unavailable.");
  if (!org) throw Error("Organization unavailable.");
  return {
    org,
    people,
    branches,
    members,
    events:
      page === "Notifications"
        ? Array.from(
            new Map(
              [...events, ...notices.map((n) => n.events)].map((e) => [
                e.id,
                e,
              ]),
            ).values(),
          )
        : events,
    tasks,
    notices,
    unread,
    scoped: scopedResult.data || [],
    v2: !scopedResult.error,
    audit,
    me,
  } as Workspace;
}
export const admin = (p: Person) => ["super", "admin"].includes(p.role);
export function capability(w: Workspace, right: string, branch?: string) {
  if (branch && !w.branches.some((b) => b.id === branch && b.active))
    return false;
  if (admin(w.me)) return true;
  const member =
    !branch ||
    w.members.some((m) => m.person === w.me.id && m.branch === branch);
  return (
    (member && w.me.permissions.includes(right)) ||
    w.scoped.some(
      (s) =>
        s.permission === right && (!branch || !s.branch || s.branch === branch),
    )
  );
}
export function editable(w: Workspace, e: EventRow) {
  if (!w.branches.some((b) => b.id === e.branch && b.active)) return false;
  if (e.visibility === "Private")
    return e.creator === w.me.id && w.me.role !== "viewer";
  return (
    admin(w.me) ||
    (w.me.role === "member" &&
      e.creator === w.me.id &&
      e.status === "Confirmed" &&
      ["Organization", "Selected users"].includes(e.visibility) &&
      w.members.some((m) => m.person === w.me.id && m.branch === e.branch)) ||
    ((w.me.role === "editor" || capability(w, "event.update", e.branch)) &&
      w.members.some((m) => m.person === w.me.id && m.branch === e.branch))
  );
}
export function staffBranch(
  w: Workspace,
  right: "event.create" | "task.create",
) {
  const branches = w.branches.filter(
    (b) =>
      b.active &&
      (admin(w.me) ||
        w.members.some((m) => m.person === w.me.id && m.branch === b.id)),
  );
  return branches.sort(
    (a, b) =>
      Number(capability(w, right, b.id)) - Number(capability(w, right, a.id)) ||
      a.id.localeCompare(b.id),
  )[0]?.id;
}
export const states = [
  "Draft",
  "Forecast",
  "Confirmed",
  "In Progress",
  "Completed",
  "Postponed",
  "Cancelled",
];
export const priorities = ["Normal", "Important", "Urgent"];
export const local = (iso: string, zone: string) =>
  DateTime.fromISO(iso, { zone }).toFormat("yyyy-MM-dd'T'HH:mm");
export function utc(v: string, zone: string) {
  const time = DateTime.fromISO(v, { zone });
  if (!time.isValid || time.toFormat("yyyy-MM-dd'T'HH:mm") !== v.slice(0, 16))
    throw Error("Choose a valid local time in the organization timezone.");
  return time.toUTC().toISO();
}
export const stamp = (iso: string, zone: string) =>
  DateTime.fromISO(iso, { zone }).toFormat("dd LLL yyyy · HH:mm");
export function taskStatus(t: Task) {
  return !["Completed", "Cancelled"].includes(t.status) &&
    Date.parse(t.due) < Date.now()
    ? "Overdue"
    : t.status;
}
export function csvCell(v: string) {
  return (
    '"' +
    (/^[\s]*[=+@-]|^[\t\r\n]/.test(v) ? "'" : "") +
    v.replaceAll('"', '""') +
    '"'
  );
}
export async function api(path: string, input: unknown) {
  const session = (await db.auth.getSession()).data.session;
  const hosted = import.meta.env.VITE_HOSTED_API_ENABLED === "1";
  const base = hosted
    ? import.meta.env.VITE_SUPABASE_URL + "/functions/v1/api/"
    : "/api/";
  const r = await fetch(base + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(hosted
        ? { Authorization: "Bearer " + import.meta.env.VITE_SUPABASE_ANON_KEY }
        : {}),
      ...(session
        ? {
            [hosted ? "X-UEMS-Authorization" : "Authorization"]:
              "Bearer " + session.access_token,
          }
        : {}),
    },
    body: JSON.stringify(input),
  });
  if (!r.ok) throw Error((await r.json()).error);
  return r.json();
}
export async function changeEvent(e: EventRow, patch: Partial<EventRow>) {
  await rows(
    db.rpc("edit_event", { item: e.id, expected_version: e.version, patch }),
  );
}
