import { Notes } from "./Notes";
import "./InstallApp";
import { BrowserRouter, useLocation, useNavigate } from "react-router";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import {
  Component,
  type ReactNode,
  lazy,
  Suspense,
  useState,
  useEffect,
  useCallback,
  useRef,
} from "react";
import { createRoot } from "react-dom/client";
import { DateTime } from "luxon";
import {
  CalendarDays,
  CalendarClock,
  CalendarCheck,
  CalendarRange,
  LayoutDashboard,
  ListTodo,
  Bell,
  NotebookPen,
  MessageSquareText,
  Network,
  ChartNoAxesColumn,
  Users,
  History,
  Settings,
  PanelLeftClose,
  Menu,
  LogOut,
  Eye,
  EyeOff,
  ArrowRight,
  LockKeyhole,
} from "lucide-react";
import {
  db,
  api,
  configured,
  capability,
  rows,
  workspace,
  admin,
  type Workspace,
  type EventRow,
} from "./data";
import { AddButton, Mark, Field, Modal, ThemeSwitch } from "./common";
import Mfa from "./Mfa";
import { cacheAgenda, clearAgenda } from "./offline";
import { eventsOnDay, eventTime, eventPhase } from "./calendar/dayEvents";
import DailyMessage from "./calendar/DailyMessage";
import "./style.css";
import { brand } from "./brand";
const Calendar = lazy(() => import("./Calendar")),
  Operations = lazy(() => import("./Operations")),
  EventForm = lazy(() => import("./EventForm"));
const AdminPortal = lazy(() => import("./admin/AdminPortal"));
const adminPages = [
  "Dashboard",
  "Branches",
  "User Management",
  "Reports",
  "Audit Logs",
  "Roles",
  "Records",
  "Annual Planner",
  "Report Centre",
  "Organization",
];
const menus = [
  ["Dashboard", LayoutDashboard],
  ["Calendar", CalendarDays],
  ["Today", CalendarCheck],
  ["Upcoming Events", CalendarClock],
  ["Forecast Events", CalendarRange],
  ["Tasks", ListTodo],
  ["Notifications", Bell],
  ["Notes", NotebookPen],
  ["Branches", Network],
  ["Reports", ChartNoAxesColumn],
  ["User Management", Users],
  ["Audit Logs", History],
  ["Settings", Settings],
  ["Roles", Users],
  ["Records", ListTodo],
  ["Annual Planner", CalendarRange],
  ["Report Centre", ChartNoAxesColumn],
  ["Organization", Settings],
] as const;
const path = (s: string) =>
  s === "Agenda"
    ? "/agenda"
    : (adminPages.includes(s) ? "/admin/" : "/") +
      s.toLowerCase().replaceAll(" ", "-");
const getPage = (pathname: string) =>
  pathname === "/"
    ? "Calendar"
    : menus.find(
        ([s]) =>
          path(s) === pathname || path(s).replace("/admin/", "/") === pathname,
      )?.[0] || (pathname === "/admin" ? "Dashboard" : "Agenda");
const queries = new QueryClient({
  defaultOptions: { queries: { retry: 1, gcTime: 60000 } },
});
class WorkspaceBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <main role="alert">
          The workspace could not be displayed.{" "}
          <button onClick={() => location.reload()}>Reload workspace</button>
        </main>
      );
    return this.props.children;
  }
}
function storageWarning() {
  console.warn("Device agenda storage is unavailable.");
}
function Login() {
  const { register, handleSubmit } = useForm<{
    username: string;
    password: string;
    remember: boolean;
  }>({ defaultValues: { remember: true } });
  const [show, setShow] = useState(false),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  async function login(f: {
    username: string;
    password: string;
    remember: boolean;
  }) {
    err("");
    wait(true);
    try {
      if (!configured)
        throw Error(
          "Configure the workspace connection in the local environment.",
        );
      localStorage.setItem("remember", f.remember ? "yes" : "no");
      const tokens = await api("login", {
        username: f.username,
        password: f.password,
      });
      const { error } = await db.auth.setSession(tokens);
      if (error) throw error;
    } catch (e) {
      err((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <main
      className={brand.standalone ? "login org-login" : "login"}
      style={{ "--green": brand.color } as React.CSSProperties}
    >
      <div className="login-theme">
        <ThemeSwitch />
      </div>
      <section className="signin">
        <form onSubmit={handleSubmit(login)}>
          {brand.standalone ? (
            <div className="org-identity">
              <Mark />
              <div>
                <strong>{brand.name}</strong>
                <small>Organizational calendar</small>
              </div>
            </div>
          ) : (
            <Mark />
          )}
          <h1>Sign in</h1>
          <p>
            {brand.preview
              ? "Local preview. Sign-in is disabled until setup is complete."
              : "Enter your " + brand.name + " account details."}
          </p>
          <Field name="Username">
            <input
              autoFocus
              required
              {...register("username", { required: true })}
              disabled={brand.preview}
              autoComplete="username"
              placeholder="Your username"
              spellCheck={false}
            />
          </Field>
          <Field name="Password">
            <span className="pass">
              <input
                {...register("password", { required: true })}
                disabled={brand.preview}
                required
                autoComplete="current-password"
                type={show ? "text" : "password"}
                placeholder="Your password"
              />
              <button
                type="button"
                className="icon"
                aria-label={show ? "Hide password" : "Show password"}
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </span>
          </Field>
          <label className="remember">
            <input {...register("remember")} type="checkbox" /> Keep me signed
            in on this device
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy || brand.preview}>
            {busy ? "Signing in…" : "Sign in"} <ArrowRight size={18} />
          </button>
          <p className="assist">
            <LockKeyhole size={17} /> For password assistance, contact your
            organization administrator.
          </p>
        </form>
      </section>
    </main>
  );
}
function Shell({ id }: { id: string }) {
  const route = useLocation(),
    navigate = useNavigate(),
    page = getPage(route.pathname);
  const pageNumber = Number(new URLSearchParams(route.search).get("page"));
  const offset =
    Number.isSafeInteger(pageNumber) && pageNumber > 0 && pageNumber <= 1000000
      ? (pageNumber - 1) * 50
      : 0;
  const historyView = ["Audit Logs", "Notifications"].includes(page)
    ? page
    : "";
  const [w, setW] = useState<Workspace | null>(null),
    [day, setDay] = useState(() => {
      const d = new URLSearchParams(location.search).get("day");
      return d && /^\d{4}-\d{2}-\d{2}$/.test(d)
        ? d
        : DateTime.now().setZone("Asia/Dhaka").toISODate()!;
    }),
    [error, err] = useState(""),
    [open, setOpen] = useState<EventRow | "new" | null>(null),
    [reportOpen, setReportOpen] = useState(false),
    [selectedSlot, setSelectedSlot] = useState<string | null>(null),
    [eventSlot, setEventSlot] = useState<string | null>(null),
    [side, sidebar] = useState(false),
    [sync, lastSync] = useState(""),
    [online, network] = useState(navigator.onLine);
  const seq = useRef(0),
    deepLink = useRef(new URLSearchParams(location.search).get("event"));
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    const date = DateTime.fromISO(day);
    try {
      const fetchWorkspace = () =>
        queries.fetchQuery({
          queryKey: ["workspace", id, day, historyView, offset],
          queryFn: () =>
            workspace(
              id,
              date.startOf("month").minus({ days: 8 }).toUTC().toISO()!,
              date.endOf("month").plus({ days: 40 }).toUTC().toISO()!,
              historyView,
              offset,
            ),
          networkMode: "always",
        });
      const pending =
        queries.getQueryState(["workspace", id, day, historyView, offset])
          ?.fetchStatus === "fetching";
      let data = await fetchWorkspace();
      if (pending && n === seq.current) data = await fetchWorkspace();
      if (n === seq.current) {
        setW(data);
        void queries.invalidateQueries({ queryKey: ["unread", id] });
        setOpen((previous) =>
          previous &&
          previous !== "new" &&
          !data.events.some(
            (e) =>
              e.id === previous.id && !e.archived && e.status !== "Cancelled",
          )
            ? null
            : previous,
        );
        if (deepLink.current) {
          setOpen(
            deepLink.current === "new" && data.me.role !== "viewer"
              ? "new"
              : data.events.find(
                  (e) =>
                    e.id === deepLink.current &&
                    !e.archived &&
                    e.status !== "Cancelled",
                ) || null,
          );
          deepLink.current = null;
        }
        void cacheAgenda(data).catch(storageWarning);
        lastSync(new Date().toLocaleTimeString());
        err("");
      }
    } catch (e) {
      if (n === seq.current) {
        setW(null);
        setOpen(null);
        err((e as Error).message);
        if (navigator.onLine) void clearAgenda().catch(storageWarning);
      }
    }
  }, [id, day, historyView, offset]);
  useEffect(() => {
    void refresh();
    let scheduled: ReturnType<typeof setTimeout> | undefined;
    const channel = db
      .channel("workspace-" + id)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "revisions" },
        () => {
          if (!scheduled)
            scheduled = setTimeout(() => {
              scheduled = undefined;
              void refresh();
            }, 100);
        },
      )
      .subscribe((s) => {
        if (s === "SUBSCRIBED") void refresh();
      });
    const timer = setInterval(() => void refresh(), 30000);
    const net = () => {
      network(navigator.onLine);
      if (navigator.onLine) void refresh();
      else {
        ++seq.current;
        setW(null);
        setOpen(null);
      }
    };
    const foreground = () => {
      if (document.visibilityState === "visible" && navigator.onLine)
        void refresh();
    };
    document.addEventListener("visibilitychange", foreground);
    window.addEventListener("online", net);
    window.addEventListener("offline", net);
    return () => {
      document.removeEventListener("visibilitychange", foreground);
      ++seq.current;
      clearInterval(timer);
      clearTimeout(scheduled);
      void db.removeChannel(channel);
      window.removeEventListener("online", net);
      window.removeEventListener("offline", net);
    };
  }, [id, refresh]);
  useEffect(
    () => () => queries.removeQueries({ queryKey: ["workspace", id] }),
    [id],
  );
  useEffect(() => {
    function closeOnNavigation() {
      setReportOpen(false);
      setOpen(null);
      setEventSlot(null);
      setSelectedSlot(null);
    }
    window.addEventListener("popstate", closeOnNavigation);
    return () => window.removeEventListener("popstate", closeOnNavigation);
  }, []);
  function go(s: string) {
    navigate(path(s));
    sidebar(false);
    setOpen(null);
    if (s === "Today" || s === "Agenda")
      setDay(
        DateTime.now()
          .setZone(w?.org.timezone || "Asia/Dhaka")
          .toISODate()!,
      );
  }
  const allowed = (s: string) =>
    !adminPages.includes(s) ||
    (!!w &&
      ((s === "Roles" && w.v2 && admin(w.me)) ||
        (s === "Annual Planner" && w.v2 && capability(w, "planner.manage")) ||
        (s === "Report Centre" &&
          w.v2 &&
          (capability(w, "reports.author") ||
            capability(w, "templates.manage"))) ||
        (s === "Records" &&
          w.v2 &&
          (capability(w, "records.write") ||
            capability(w, "records.review"))) ||
        (["Dashboard", "Organization"].includes(s) && admin(w.me)) ||
        (s === "Reports" && capability(w, "report.view")) ||
        (s === "User Management" && capability(w, "user.manage")) ||
        (s === "Audit Logs" && capability(w, "audit.view")) ||
        (s === "Branches" && capability(w, "branch.manage"))));
  const firstAdmin = adminPages.find(allowed);
  const view =
      route.pathname === "/admin" && firstAdmin
        ? firstAdmin
        : allowed(page)
          ? page
          : "Agenda",
    cal = [
      "Calendar",
      "Agenda",
      "Today",
      "Upcoming Events",
      "Forecast Events",
    ].includes(view);
  const portal = adminPages.includes(view);
  const [showPast, setShowPast] = useState(true);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!cal || !w) return;
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      const time = Date.now();
      setNow(time);
      // Wake at the next visible start or end instead of repainting every minute.
      let next = Infinity;
      for (const event of w.events) {
        if (event.archived || event.status === "Cancelled") continue;
        const start = Date.parse(event.starts);
        const end = Date.parse(event.ends);
        if (start > time) next = Math.min(next, start);
        else if (end > time) next = Math.min(next, end);
      }
      if (Number.isFinite(next))
        timer = window.setTimeout(tick, Math.min(next - time, 2147483647));
    };
    tick();
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [cal, w]);
  const selectedEvents =
    w && selectedSlot
      ? eventsOnDay(w.events, selectedSlot, w.org.timezone).filter(
          (e) => showPast || eventPhase(e, now) !== "past",
        )
      : [];
  const { data: unread = 0 } = useQuery<number>({
    queryKey: ["unread", id],
    queryFn: async () => Number(await rows(db.rpc("event_unread"))),
    enabled: !!w,
  });
  const swipeStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);
  function dismissDrawer() {
    sidebar(false);
    menuToggle.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (!side) return;
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && matchMedia("(max-width: 800px)").matches)
        dismissDrawer();
    }
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [side]);
  async function logout() {
    await clearAgenda().catch(storageWarning);
    try {
      const reg = await navigator.serviceWorker?.getRegistration(),
        sub = await reg?.pushManager?.getSubscription();
      if (sub) {
        await db.from("push_devices").delete().eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
    } finally {
      try {
        await db.auth.signOut({ scope: "local" });
      } finally {
        queries.clear();
        localStorage.removeItem("uems.auth");
        sessionStorage.removeItem("uems.auth");
        location.replace("/agenda");
      }
    }
  }
  return (
    <div
      className={"shell " + (side ? "side-open" : "")}
      style={{ "--green": w?.org.color || brand.color } as React.CSSProperties}
    >
      {side && (
        <button
          type="button"
          className="drawer-backdrop"
          aria-label="Close navigation"
          onClick={dismissDrawer}
        />
      )}
      <aside
        id="workspace-navigation"
        onPointerDown={(event) => {
          if (side && event.isPrimary && event.pointerType !== "mouse") {
            swipeStart.current = {
              id: event.pointerId,
              x: event.clientX,
              y: event.clientY,
            };
          }
        }}
        onPointerCancel={() => {
          swipeStart.current = null;
        }}
        onPointerUp={(event) => {
          const start = swipeStart.current;
          swipeStart.current = null;
          if (!start || start.id !== event.pointerId) return;
          const left = start.x - event.clientX;
          if (left >= 48 && left > 1.5 * Math.abs(start.y - event.clientY))
            dismissDrawer();
        }}
      >
        <div className="brand">
          {w?.org.logo ? (
            <img src={w.org.logo} alt="Organization logo" />
          ) : (
            <Mark />
          )}
        </div>
        <div className="org">{w?.org.name || "Organizational workspace"}</div>
        <nav aria-label={portal ? "Administration" : "Staff navigation"}>
          {portal && (
            <button onClick={() => go("Calendar")}>Return to calendar</button>
          )}
          {!portal && w && !admin(w.me) && (
            <strong className="sidebar-name">{w.me.display_name}</strong>
          )}
          {!portal && w && admin(w.me) && firstAdmin && (
            <button onClick={() => go(firstAdmin)}>Administration</button>
          )}
          {menus
            .filter(([s]) =>
              portal ? adminPages.includes(s) && allowed(s) : s === "Settings",
            )
            .map(([s, Icon]) => (
              <button
                key={s}
                className={
                  view === s || (s === "Today" && view === "Agenda")
                    ? "selected"
                    : ""
                }
                onClick={() => go(s)}
              >
                <Icon size={18} />
                {s}
              </button>
            ))}
        </nav>
        {brand.developer && (
          <div className="developer-credit">
            <span>Dev By</span> <strong>{brand.developer}</strong>{" "}
            <span>{brand.unit}</span>
          </div>
        )}
        <button className="logout" onClick={() => void logout()}>
          <LogOut size={17} /> Sign out
        </button>
      </aside>
      <div className="content">
        <header className="top">
          <button
            className="icon"
            aria-label="Toggle sidebar"
            ref={menuToggle}
            aria-controls="workspace-navigation"
            onClick={() => sidebar(!side)}
          >
            {side ? <PanelLeftClose /> : <Menu />}
          </button>
          <span>
            {portal ? "Administration" : w?.org.name || brand.shortName}
          </span>
          <button
            className="icon notification-button"
            aria-label={"Notifications, " + unread + " unread"}
            aria-current={view === "Notifications" ? "page" : undefined}
            onClick={() => go("Notifications")}
          >
            <Bell size={20} />
            {unread > 0 && <b>{unread > 99 ? "99+" : unread}</b>}
          </button>
          <ThemeSwitch />
        </header>
        <main className="workspace">
          {view !== "Calendar" && (
            <div className="page-title">
              <h1>{view === "Agenda" ? "Your agenda" : view}</h1>
            </div>
          )}
          {!online && (
            <p role="status">
              Offline · Last synchronized {sync || "before this session"} ·{" "}
              <a href="/offline.html">Open offline agenda</a>
            </p>
          )}
          {error && (
            <p role="alert">
              {error} <button onClick={() => void refresh()}>Retry</button>
            </p>
          )}
          <Suspense fallback={<p>Loading workspace…</p>}>
            {w ? (
              view === "Notes" ? (
                <Notes user={id} />
              ) : cal ? (
                <Calendar
                  now={now}
                  showPast={showPast}
                  setShowPast={setShowPast}
                  key={view + route.search}
                  w={w}
                  day={day}
                  setDay={setDay}
                  selectSlot={setSelectedSlot}
                  page={view}
                  open={setOpen}
                  refresh={refresh}
                />
              ) : portal ? (
                <AdminPortal
                  key={view + route.search}
                  page={view}
                  w={w}
                  refresh={refresh}
                  open={setOpen}
                />
              ) : (
                <Operations
                  key={view + route.key}
                  w={w}
                  page={view}
                  refresh={refresh}
                  open={setOpen}
                />
              )
            ) : !error && online ? (
              <p aria-busy="true">Synchronizing workspace…</p>
            ) : null}
            {w && selectedSlot && (
              <Modal
                compact
                title={DateTime.fromISO(selectedSlot, {
                  zone: w.org.timezone,
                }).toFormat("cccc, d LLLL yyyy")}
                close={() => setSelectedSlot(null)}
              >
                <section
                  className="day-events"
                  aria-label="Events on this date"
                >
                  {selectedEvents.map((event) => (
                    <button
                      className={"phase-" + eventPhase(event, now)}
                      key={event.id}
                      onClick={() => {
                        setSelectedSlot(null);
                        setOpen(event);
                      }}
                    >
                      <small>{eventTime(event, w.org.timezone)}</small>
                      <strong>{event.title}</strong>
                      {event.location && <small>{event.location}</small>}
                    </button>
                  ))}
                </section>
                {w.me.role === "viewer" ? (
                  selectedEvents.length === 0 && <p>No events on this date.</p>
                ) : (
                  <footer className="create-actions">
                    <button
                      className="primary"
                      onClick={() => {
                        setEventSlot(selectedSlot);
                        setSelectedSlot(null);
                        setOpen("new");
                      }}
                    >
                      <CalendarDays size={18} />
                      Create Event
                    </button>
                    <button
                      onClick={() => {
                        const params = new URLSearchParams({
                          create: "1",
                          slot: selectedSlot,
                        });
                        setSelectedSlot(null);
                        navigate("/tasks?" + params);
                      }}
                    >
                      <ListTodo size={18} />
                      Assign Task
                    </button>
                  </footer>
                )}
              </Modal>
            )}
            {open &&
              w &&
              (open === "new" ||
                w.events.some(
                  (e) =>
                    e.id === open.id && !e.archived && e.status !== "Cancelled",
                )) && (
                <EventForm
                  w={w}
                  key={open === "new" ? "new" : open.id}
                  event={
                    open === "new"
                      ? undefined
                      : w.events.find((e) => e.id === open.id)
                  }
                  date={eventSlot ?? day}
                  close={() => {
                    setOpen(null);
                    setEventSlot(null);
                  }}
                  refresh={refresh}
                />
              )}
          </Suspense>
          {w && historyView && (
            <nav aria-label="History pages">
              {offset > 0 && (
                <button onClick={() => navigate("?page=" + offset / 50)}>
                  Previous page
                </button>
              )}
              {(page === "Audit Logs" ? w.audit : w.notices).length > 50 && (
                <button onClick={() => navigate("?page=" + (offset / 50 + 2))}>
                  Next page
                </button>
              )}
            </nav>
          )}
        </main>
      </div>
      {w && cal && w.me.role !== "viewer" && (
        <AddButton
          label="Add event"
          onClick={() => {
            setEventSlot(day);
            setOpen("new");
          }}
        />
      )}
      <nav
        className={portal ? "mobile-nav" : "mobile-nav staff-shortcuts"}
        aria-label={portal ? "Administration shortcuts" : "Staff shortcuts"}
      >
        {portal && (
          <button onClick={() => go("Calendar")}>
            <CalendarDays size={18} />
            Calendar
          </button>
        )}
        {menus
          .filter(([s]) =>
            portal
              ? ["Roles", "Records", "Audit Logs"].includes(s) && allowed(s)
              : ["Calendar", "Tasks", "Notes"].includes(s),
          )
          .map(([s, I]) => (
            <button
              key={s}
              aria-current={
                !reportOpen && (s === "Calendar" ? cal : view === s)
                  ? "page"
                  : undefined
              }

              onClick={() => go(s)}
            >
              <I size={19} />
              {s}
            </button>
          ))}
        {!portal && (
          <button
            disabled={!w}
            aria-haspopup="dialog"
            aria-expanded={reportOpen}
            onClick={() => setReportOpen(true)}
          >
            <MessageSquareText size={19} />
            Daily message
          </button>
        )}
      </nav>
      {reportOpen && w && !portal && (
        <DailyMessage
          day={day}
          zone={w.org.timezone}
          org={w.org}
          close={() => setReportOpen(false)}
        />
      )}
    </div>
  );
}
function Gate({ id }: { id: string }) {
  const [gate, set] = useState("loading");
  useEffect(() => {
    let active = true;
    async function check() {
      const { data, error } =
        await db.auth.mfa.getAuthenticatorAssuranceLevel();
      if (error || !data) throw Error("Session unavailable");
      if (data.currentLevel === "aal2") return "ready";
      if (data.nextLevel === "aal2") return "challenge";
      return (await rows(db.rpc("privileged_mfa_required")))
        ? "enroll"
        : "ready";
    }
    void check()
      .then((next) => {
        if (active) set(next);
      })
      .catch(() => {
        if (active) set("error");
      });
    return () => {
      active = false;
    };
  }, [id]);
  return gate === "ready" ? (
    <Shell id={id} />
  ) : (
    <main className="workspace">
      {gate === "challenge" || gate === "enroll" ? (
        <Mfa challenge={gate === "challenge"} done={() => set("ready")} />
      ) : (
        <p>
          {gate === "error"
            ? "Account verification unavailable."
            : "Verifying session…"}
        </p>
      )}
      <button onClick={() => void db.auth.signOut({ scope: "local" })}>
        Sign out
      </button>
    </main>
  );
}
function App() {
  const [id, setId] = useState<string | null | undefined>();
  useEffect(() => {
    const { data } = db.auth.onAuthStateChange((event, s) => {
      if (event === "SIGNED_OUT" || !s) {
        queries.clear();
        void clearAgenda().catch(storageWarning);
      }
      setId(s?.user.id || null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return id === undefined ? (
    <main className="loading">Opening {brand.name}…</main>
  ) : id ? (
    <Gate key={id} id={id} />
  ) : (
    <Login />
  );
}
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queries}>
    <BrowserRouter>
      <WorkspaceBoundary>
        <App />
      </WorkspaceBoundary>
    </BrowserRouter>
  </QueryClientProvider>,
);
if ("serviceWorker" in navigator)
  window.addEventListener(
    "load",
    () => void navigator.serviceWorker.register("/sw.js"),
  );
