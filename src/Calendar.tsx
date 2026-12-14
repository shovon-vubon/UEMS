import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import timeGrid from "@fullcalendar/timegrid";
import list from "@fullcalendar/list";
import interaction from "@fullcalendar/interaction";
import luxon from "@fullcalendar/luxon3";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { DateTime } from "luxon";
import {
  changeEvent,
  editable,
  states,
  priorities,
  type Workspace,
  type EventRow,
} from "./data";
import { Empty } from "./common";
import DailyMessage from "./calendar/DailyMessage";
export default function Calendar({
  w,
  day,
  setDay,
  create,
  page,
  open,
  refresh,
}: {
  w: Workspace;
  day: string;
  setDay: (s: string) => void;
  create?: (slot: string) => void;
  page: string;
  open: (e: EventRow) => void;
  refresh: () => void;
}) {
  const zone = w.org.timezone,
    ref = useRef<FullCalendar>(null),
    [view, setView] = useState(
      page === "Calendar" ? "dayGridMonth" : "listWeek",
    ),
    [filters, show] = useState(false),
    [search, find] = useState(""),
    [status, setStatus] = useState(""),
    [priority, setPriority] = useState(""),
    [participant, selectParticipant] = useState(""),
    [tasks, setTasks] = useState(page !== "Calendar"),
    [archived, setArchived] = useState(false);
  const key = "branch-filter/" + w.me.id;
  const [hidden, hide] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(saved)
        ? saved.filter((id) => typeof id === "string")
        : [];
    } catch {
      return [];
    }
  });
  const [message, msg] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  useEffect(() => {
    ref.current?.getApi().gotoDate(day);
  }, [day]);
  const date = DateTime.fromISO(day, { zone }),
    events = w.events.filter(
      (e) =>
        e.archived === archived &&
        !hidden.includes(e.branch) &&
        (!status || e.status === status) &&
        (!priority || e.priority === priority) &&
        (!participant ||
          e.creator === participant ||
          e.participants.includes(participant)) &&
        [
          e.title,
          e.location,
          e.description,
          e.status,
          e.priority,
          w.people.find((p) => p.id === e.creator)?.display_name,
          w.branches.find((b) => b.id === e.branch)?.name,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (page !== "Forecast Events" || e.status === "Forecast") &&
        (page !== "Upcoming Events" || Date.parse(e.ends) > Date.now()),
    );
  function shift(by: number) {
    setDay(
      (view === "dayGridMonth"
        ? date.plus({ months: by })
        : date.plus({
            days:
              by *
              (view === "timeGridDay" ||
              (page === "Today" && view === "listWeek")
                ? 1
                : view === "threeDay"
                  ? 3
                  : 7),
          })
      ).toISODate()!,
    );
  }
  const agenda = page !== "Calendar" && view === "listWeek",
    until = date.plus({
      days:
        page === "Today"
          ? 1
          : page === "Upcoming Events" || page === "Forecast Events"
            ? 32
            : 7,
    });
  const agendaEvents = events.filter(
    (e) =>
      Date.parse(e.starts) < +until &&
      Date.parse(e.ends) > +date.startOf("day"),
  );
  const filteredTasks = w.tasks.filter(
    (t) =>
      !hidden.includes(t.branch) &&
      !["Cancelled", "Completed"].includes(t.status) &&
      (!participant || t.assignee === participant) &&
      (!priority || t.priority === priority) &&
      [t.title, t.description]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const groupDate = (e: EventRow) =>
    DateTime.fromMillis(
      Math.max(Date.parse(e.starts), date.startOf("day").toMillis()),
      { zone },
    ).toISODate()!;
  const agendaTasks = filteredTasks.filter(
    (t) =>
      tasks &&
      Date.parse(t.due) >= +date.startOf("day") &&
      Date.parse(t.due) < +until &&
      !["Cancelled", "Completed"].includes(t.status) &&
      !hidden.includes(t.branch),
  );
  const days = Array.from(
    new Set([
      ...agendaEvents.map(groupDate),
      ...agendaTasks.map((t) => DateTime.fromISO(t.due, { zone }).toISODate()!),
    ]),
  ).sort();
  return (
    <>
      <div className="toolbar">
        <div className="date-controls">
          <button
            onClick={() => setDay(DateTime.now().setZone(zone).toISODate()!)}
          >
            Today
          </button>
          <button
            aria-label="Previous period"
            className="icon"
            onClick={() => shift(-1)}
          >
            <ChevronLeft />
          </button>
          <button
            aria-label="Next period"
            className="icon"
            onClick={() => shift(1)}
          >
            <ChevronRight />
          </button>
          <b>{date.toFormat("LLLL yyyy")}</b>
        </div>
        <div>
          <input
            type="date"
            aria-label="Go to date"
            value={day}
            onChange={(e) => e.target.value && setDay(e.target.value)}
          />
          <select
            aria-label="Calendar view"
            value={view}
            onChange={(e) => {
              setView(e.target.value);
              ref.current?.getApi().changeView(e.target.value);
            }}
          >
            {Object.entries({
              listWeek: "Agenda",
              timeGridDay: "Day",
              threeDay: "Three days",
              timeGridWeek: "Week",
              dayGridMonth: "Month",
            }).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="searchbar">
        <label>
          <Search size={17} />
          <input
            placeholder="Search events"
            aria-label="Search events"
            value={search}
            onChange={(e) => find(e.target.value)}
          />
        </label>
        <button onClick={() => show(!filters)} aria-expanded={filters}>
          <SlidersHorizontal size={15} /> Filters
        </button>
        {page === "Calendar" && (
          <button onClick={() => setReportOpen(true)}>Daily message</button>
        )}
      </div>
      {reportOpen && (
        <DailyMessage day={day} zone={zone} org={w.me.org} close={() => setReportOpen(false)} />
      )}
      {filters && (
        <div className="filters">
          <select
            aria-label="Filter participant"
            value={participant}
            onChange={(e) => selectParticipant(e.target.value)}
          >
            <option value="">All participants</option>
            {w.people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.display_name}
              </option>
            ))}
          </select>
          {w.branches.map((b) => (
            <label key={b.id}>
              <input
                type="checkbox"
                checked={!hidden.includes(b.id)}
                onChange={() => {
                  const a = hidden.includes(b.id)
                    ? hidden.filter((x) => x !== b.id)
                    : [...hidden, b.id];
                  hide(a);
                  localStorage.setItem(key, JSON.stringify(a));
                }}
              />
              <i style={{ background: b.color }} />
              {b.name}
            </label>
          ))}
          <select
            aria-label="Filter status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Filter priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          >
            <option value="">All priorities</option>
            {priorities.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <label>
            <input
              type="checkbox"
              checked={tasks}
              onChange={(e) => setTasks(e.target.checked)}
            />{" "}
            Task deadlines
          </label>
          <label>
            <input
              type="checkbox"
              checked={archived}
              onChange={(e) => setArchived(e.target.checked)}
            />{" "}
            Archived events
          </label>
        </div>
      )}
      {message && <p role="alert">{message}</p>}
      {agenda ? (
        <section className="agenda">
          {!days.length && (
            <Empty>No events or deadlines in this period.</Empty>
          )}
          {days.map((d) => (
            <section key={d}>
              <h3>{DateTime.fromISO(d, { zone }).toFormat("cccc, d LLLL")}</h3>
              {agendaEvents
                .filter((e) => groupDate(e) === d)
                .map((e) => (
                  <button
                    className={
                      "agenda-row " +
                      (e.status === "Forecast" ? "forecast" : "")
                    }
                    key={e.id}
                    onClick={() => open(e)}
                  >
                    <time>
                      {e.all_day
                        ? "All day"
                        : DateTime.fromISO(e.starts, { zone }).toFormat(
                            "HH:mm",
                          )}
                      <small>
                        {DateTime.fromISO(e.ends, { zone }).toFormat("HH:mm")}
                      </small>
                    </time>
                    <i
                      style={{
                        background: w.branches.find((b) => b.id === e.branch)
                          ?.color,
                      }}
                    />
                    <span>
                      <strong>{e.title}</strong>
                      <small>
                        {w.branches.find((b) => b.id === e.branch)?.name}
                        {e.reminders.length ? " · Reminder set" : ""}
                      </small>
                    </span>
                    <em>
                      {e.priority !== "Normal" ? e.priority + " · " : ""}
                      {e.status}
                    </em>
                  </button>
                ))}
              {agendaTasks
                .filter(
                  (t) => DateTime.fromISO(t.due, { zone }).toISODate() === d,
                )
                .map((t) => (
                  <p className="task-line" key={t.id}>
                    {DateTime.fromISO(t.due, { zone }).toFormat("HH:mm")} · Task
                    due · {t.title}
                  </p>
                ))}
            </section>
          ))}
        </section>
      ) : (
        <FullCalendar
          ref={ref}
          plugins={[dayGrid, timeGrid, list, interaction, luxon]}
          initialView={view}
          initialDate={day}
          timeZone={zone}
          nowIndicator
          height="auto"
          headerToolbar={false}
          views={{ threeDay: { type: "timeGrid", duration: { days: 3 } } }}
          events={[
            ...events.map((e) => ({
              id: e.id,
              title: e.title,
              start: e.starts,
              end: e.ends,
              allDay: e.all_day,
              color: w.branches.find((b) => b.id === e.branch)?.color,
              editable: editable(w, e),
              classNames: e.status === "Forecast" ? ["forecast"] : [],
            })),
            ...(tasks
              ? filteredTasks.map((t) => ({
                  id: "task/" + t.id,
                  title: "Task · " + t.title,
                  start: t.due,
                  editable: false,
                }))
              : []),
          ]}
          navLinks={!!create && view === "dayGridMonth"}
          navLinkHint={(label) => "Create on " + label}
          navLinkDayClick={(date) => create?.(DateTime.fromJSDate(date, { zone }).toISODate()!)}
          dateClick={create && (({ dateStr }) => create(dateStr))}
          dayMaxEvents={3}
          eventClick={(a) => {
            const e = events.find((x) => x.id === a.event.id);
            if (e) open(e);
            else msg(a.event.title);
          }}
          eventChange={async (a) => {
            const e = events.find((x) => x.id === a.event.id);
            if (!e || !confirm("Save this schedule change?")) return a.revert();
            try {
              await changeEvent(e, {
                starts: a.event.start!.toISOString(),
                ends:
                  a.event.end?.toISOString() ||
                  new Date(
                    +a.event.start! + Date.parse(e.ends) - Date.parse(e.starts),
                  ).toISOString(),
                all_day: a.event.allDay,
              });
              refresh();
            } catch (x) {
              a.revert();
              msg((x as Error).message);
            }
          }}
        />
      )}
    </>
  );
}
