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
  id: string;
  name: string;
  color: string;
  timezone: string;
  logo: string;
  default_reminders: number[];
  retention_days: number;
  offline_minutes: number;
  default_visibility: string;
};
export type Branch = {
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
  me: Person;
  org: Org;
  people: Person[];
  branches: Branch[];
  members: { person: string; branch: string }[];
  events: EventRow[];
  tasks: Task[];
  notices: Notice[];
  unread:number;
  audit: Audit[];
};
export async function rows<T>(
  q: PromiseLike<{ data: T | null; error: { message: string } | null }>,
) {
  const { data, error } = await q;
  if (error) throw Error(error.message);
  return data as T;
}
export async function workspace(
  id: string,
  from: string,
  to: string,
): Promise<Workspace> {
  const me = (await rows(
    db.from("profiles").select("*").eq("id", id).single(),
  )) as Person;
  if (!me?.active) throw Error("Account unavailable.");
  const [org, people, branches, members, events, tasks, notices, audit, unread] =
    await Promise.all([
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
      rows(
        db
          .from("notifications")
          .select("*")
          .eq("person", id)
          .lte("due", new Date().toISOString())
          .order("due", { ascending: false })
          .limit(500),
      ),
      rows(
        db
          .from("audit_logs")
          .select("*")
          .order("id", { ascending: false })
          .limit(200),
      ),
      rows(db.rpc("inbox_unread")),
    ]);
  if (!org) throw Error("Organization unavailable.");
  return {
    org,
    people,
    branches,
    members,
    events,
    tasks,
    notices,
    unread,
    audit,
    me,
  } as Workspace;
}
export const admin = (p: Person) => ["super", "admin"].includes(p.role);
export function editable(w: Workspace, e: EventRow) {
  if (e.visibility === "Private")
    return e.creator === w.me.id && w.me.role !== "viewer";
  return (
    admin(w.me) ||
    ((w.me.role === "editor" || w.me.permissions.includes("event.update")) &&
      w.members.some((m) => m.person === w.me.id && m.branch === e.branch))
  );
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
export const utc = (v: string, zone: string) =>
  DateTime.fromISO(v, { zone }).toUTC().toISO();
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
  const r = await fetch("/api/" + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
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
