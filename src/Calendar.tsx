import FullCalendar from "@fullcalendar/react";
import dayGrid from "@fullcalendar/daygrid";
import timeGrid from "@fullcalendar/timegrid";
import list from "@fullcalendar/list";
import interaction from "@fullcalendar/interaction";
import luxon from "@fullcalendar/luxon3";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { DateTime } from "luxon";
import { changeEvent, editable, type Workspace, type EventRow } from "./data";
import { Empty } from "./common";
import { eventsOnDay, eventPhase } from "./calendar/dayEvents";
export default function Calendar({
  now,
  showPast,
  setShowPast,
  w,
  day,
  setDay,
  selectSlot,
  page,
  open,
  refresh,
}: {
  now: number;
  showPast: boolean;
  setShowPast: (show: boolean) => void;
  w: Workspace;
  day: string;
  setDay: (s: string) => void;
  selectSlot: (slot: string) => void;
  page: string;
  open: (e: EventRow) => void;
  refresh: () => void;
}) {
  const zone = w.org.timezone,
    ref = useRef<FullCalendar>(null),
    [view, setView] = useState(
      page === "Calendar" ? "dayGridMonth" : "listWeek",
    ),
    tasks = page !== "Calendar";
  const [message, msg] = useState("");
  useEffect(() => {
    ref.current?.getApi().gotoDate(day);
  }, [day]);
  const date = DateTime.fromISO(day, { zone }),
    events = w.events.filter(
      (e) =>
        !e.archived &&
        e.status !== "Cancelled" &&
        (page !== "Forecast Events" || e.status === "Forecast") &&
        ((showPast && page !== "Upcoming Events") || eventPhase(e, now) !== "past"),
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
    (t) => !["Cancelled", "Completed"].includes(t.status),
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
      !["Cancelled", "Completed"].includes(t.status),
  );
  const days = Array.from(
    new Set([
      ...agendaEvents.map(groupDate),
      ...agendaTasks.map((t) => DateTime.fromISO(t.due, { zone }).toISODate()!),
    ]),
  ).sort();
  return (
    <>
      <div className="toolbar calendar-toolbar">
        <div className="date-controls">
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
      {page !== "Upcoming Events" && (
        <label className="past-filter">
          <input type="checkbox" checked={showPast}
            onChange={(e) => setShowPast(e.target.checked)} />
          Show past events
        </label>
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
                      "agenda-row phase-" + eventPhase(e, now) + " " +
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
                      {e.priority !== "Normal" ? "★ Important · " : ""}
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
              title: (e.priority !== "Normal" ? "★ " : "") + e.title,
              start: e.starts,
              end: e.ends,
              allDay: e.all_day,
              color: w.branches.find((b) => b.id === e.branch)?.color,
              editable: editable(w, e),
              classNames: [
                "phase-" + eventPhase(e, now),
                ...(e.status === "Forecast" ? ["forecast"] : []),
              ],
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
          navLinks
          navLinkHint={(label) => "View events on " + label}
          navLinkDayClick={(date) =>
            selectSlot(DateTime.fromJSDate(date, { zone }).toISODate()!)
          }
          dateClick={({ dateStr }) => selectSlot(dateStr)}
          dayMaxEvents={3}
          eventClick={(a) => {
            const e = events.find((x) => x.id === a.event.id);
            if (!e) return msg(a.event.title);
            if (view === "dayGridMonth" && !a.el.closest(".fc-popover")) {
              // A multi-day bar may span cells beyond the one that owns it.
              const cell = a.jsEvent.detail
                ? document
                    .elementsFromPoint(a.jsEvent.clientX, a.jsEvent.clientY)
                    .find((node) => node.matches(".fc-daygrid-day[data-date]"))
                : null;
              const slot = (cell ?? a.el.closest("[data-date]"))?.getAttribute(
                "data-date",
              );
              if (slot && eventsOnDay(events, slot, zone).length > 1)
                return selectSlot(slot);
            }
            open(e);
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
