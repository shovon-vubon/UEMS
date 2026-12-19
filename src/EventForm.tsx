import { useState, useRef, type FormEvent } from "react";
import { DateTime } from "luxon";
import { Field, Modal } from "./common";
import RecurrenceFields from "./calendar/RecurrenceFields";
import {
  db,
  rows,
  stamp,
  utc,
  local,
  changeEvent,
  editable,
  admin,
  capability,
  staffBranch,
  type Workspace,
  type EventRow,
} from "./data";

type Props = {
  w: Workspace;
  event?: EventRow;
  date: string;
  close: () => void;
  refresh: () => void;
};
type Audience = { mode: string; ids: string[] };
function Viewers({
  w,
  value,
  change,
  creator,
}: {
  w: Workspace;
  creator?: string;
  value: Audience;
  change: (a: Audience) => void;
}) {
  const [query, search] = useState("");
  return (
    <details className="viewers">
      <summary>
        Viewers ·{" "}
        {value.mode === "Organization"
          ? "Everyone"
          : value.mode === "Selected users"
            ? value.ids.length + " selected"
            : "Restricted"}
      </summary>
      <label className="inline-check">
        <input
          type="checkbox"
          checked={value.mode === "Organization"}
          onChange={(ev) =>
            change({
              mode: ev.target.checked ? "Organization" : "Selected users",
              ids: [],
            })
          }
        />
        Everyone
      </label>
      {!["Organization", "Selected users"].includes(value.mode) && (
        <small>Current restricted audience retained unless replaced.</small>
      )}
      <input
        type="search"
        aria-label="Find viewers"
        placeholder="Find viewers"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="viewer-options">
        {w.people
          .filter(
            (p) =>
              p.active &&
              p.id !== (creator ?? w.me.id) &&
              (p.display_name + " " + p.username)
                .toLowerCase()
                .includes(query.toLowerCase()),
          )
          .map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={value.ids.includes(p.id)}
                onChange={(e) =>
                  change({
                    mode: "Selected users",
                    ids: e.target.checked
                      ? [...value.ids, p.id]
                      : value.ids.filter((id) => id !== p.id),
                  })
                }
              />
              {p.display_name} ({p.username})
            </label>
          ))}
      </div>
      {value.mode === "Selected users" && !value.ids.length && (
        <small>Choose viewers or explicitly select Everyone.</small>
      )}
    </details>
  );
}

function Reminder({
  offsets,
  change,
  start,
}: {
  offsets: number[];
  change: (v: number[]) => void;
  start: DateTime;
}) {
  const [unit, setUnit] = useState(1),
    [text, setText] = useState(String(offsets[0] ?? 15));
  const fire = start.minus({ minutes: offsets[0] || 0 });
  return (
    <fieldset>
      <legend>Reminder</legend>
      <label className="inline-check">
        <input
          type="checkbox"
          checked={!!offsets.length}
          onChange={(e) =>
            change(e.target.checked ? [Number(text) * unit] : [])
          }
        />
        Enable reminder
      </label>
      {!!offsets.length && (
        <>
          <div className="reminder-row">
            <input
              required
              aria-label="Reminder amount"
              min="0"
              max={525600 / unit}
              step="1"
              type="number"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                change([Number(e.target.value) * unit]);
              }}
            />
            <select
              aria-label="Reminder unit"
              value={unit}
              onChange={(e) => {
                setUnit(+e.target.value);
                change([Number(text) * +e.target.value]);
              }}
            >
              <option value="1">Minutes</option>
              <option value="60">Hours</option>
            </select>{" "}
            before event
          </div>
          {offsets.length > 1 && (
            <small>
              Existing reminders ({offsets.join(", ")} minutes) stay until
              replaced.
            </small>
          )}
          {fire.isValid && (
            <small>
              Notification scheduled for {fire.toFormat("dd LLL yyyy · HH:mm")}
              {fire.toMillis() < Date.now()
                ? " · This time is in the past."
                : ""}
            </small>
          )}
        </>
      )}
    </fieldset>
  );
}

export default function EventForm({ w, event, date, close, refresh }: Props) {
  const zone = w.org.timezone;
  const [baseline, freeze] = useState<EventRow>(),
    e = baseline ?? event;
  const [mode, setMode] = useState(event ? "details" : "edit"),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  const [vectors, setVectors] = useState<
    Record<string, Record<string, number> | null>
  >({});
  const nextHour = DateTime.now()
    .setZone(zone)
    .plus({ minutes: (w.org.default_reminders[0] ?? 15) + 60 })
    .startOf("hour");
  const initial = e
    ? local(e.starts, zone)
    : date.length === 10
      ? date === nextHour.toISODate() && nextHour.hour > 9
        ? local(nextHour.toISO()!, zone)
        : date + "T09:00"
      : local(date, zone);
  const [start, setStart] = useState(initial),
    [end, setEnd] = useState(
      e
        ? local(e.ends, zone)
        : local(
            DateTime.fromISO(initial, { zone }).plus({ hours: 1 }).toISO()!,
            zone,
          ),
    );
  const [manual, setManual] = useState(!!e),
    [allDay, setDay] = useState(e?.all_day ?? false);
  const [audience, select] = useState<Audience>(),
    [offsets, remind] = useState<number[]>(),
    [priority, choose] = useState<string>();
  const viewers = audience ?? {
    mode: e?.visibility ?? "Organization",
    ids: e?.visibility === "Selected users" ? e.audience : [],
  };
  const reminders = offsets ??
    e?.reminders ?? [w.org.default_reminders[0] ?? 15];
  const branch = e?.branch ?? staffBranch(w, "event.create");
  const canEdit = e && editable(w, e);
  const canDelete =
    canEdit &&
    ((e.creator === w.me.id &&
      ["Private", "Selected users", "Organization"].includes(e.visibility)) ||
      admin(w.me) ||
      w.me.role === "editor" ||
      capability(w, "event.delete", e.branch));
  const canMark =
    admin(w.me) ||
    w.me.role === "editor" ||
    capability(w, "event.mark_important", branch) ||
    viewers.mode === "Private";
  const person = (id: string) =>
    w.people.find((p) => p.id === id)?.display_name ?? "Unavailable";
  const submitting = useRef(false);
  async function act(work: () => Promise<unknown>, exit = true) {
    if (submitting.current) return;
    submitting.current = true;
    wait(true);
    err("");
    try {
      await work();
      if (exit) {
        close();
        refresh();
      }
    } catch (x) {
      err((x as Error).message);
    } finally {
      submitting.current = false;
      wait(false);
    }
  }
  function begin(next: string) {
    if (!event) return;
    void act(async () => {
      if (event.series_id) {
        const pairs = await Promise.all(
          ["Future", "Series"].map(async (scope_name) => [
            scope_name,
            await rows(
              db.rpc("series_versions", { item: event.id, scope_name }),
            ),
          ]),
        );
        setVectors(Object.fromEntries(pairs));
      }
      freeze(event);
      setStart(local(event.starts, zone));
      setEnd(local(event.ends, zone));
      setDay(event.all_day);
      setMode(next);
    }, false);
  }
  async function update(patch: Partial<EventRow>, scope: string) {
    if (!e) return;
    if (!scope || scope === "One") return changeEvent(e, patch);
    if (vectors[scope]?.[e.id] !== e.version)
      throw Error("Event changed. Reopen its latest version.");
    await rows(
      db.rpc("edit_event_series", {
        item: e.id,
        scope_name: scope,
        expected_versions: vectors[scope],
        patch,
      }),
    );
  }
  const scope = e?.series_id && (
    <Field name={mode === "delete" ? "Delete from" : "Apply edit to"}>
      <select name="scope">
        <option value="One">This occurrence</option>
        {vectors.Future && (
          <option value="Future">This and future occurrences</option>
        )}
        {vectors.Series && <option value="Series">Entire series</option>}
      </select>
    </Field>
  );
  const dateOf = (v: string) => DateTime.fromISO(v, { zone }).startOf("day");
  function save(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget),
      v = (k: string) => String(f.get(k) || "");
    void act(async () => {
      if (mode === "delete") return update({ archived: true }, v("scope"));
      if (!branch)
        throw Error("Ask an administrator to add you to an active branch.");
      const title = v("title").trim();
      if (!title) throw Error("Enter an event title.");
      if (viewers.mode === "Selected users" && !viewers.ids.length)
        throw Error("Select viewers or choose Everyone.");
      const starts = allDay ? dateOf(start).toUTC().toISO() : utc(start, zone);
      const ends = allDay ? dateOf(end).toUTC().toISO() : utc(end, zone);
      if (!starts || !ends || ends <= starts)
        throw Error("End time must follow the start time.");
      if (
        (!e || offsets || local(e.starts, zone) !== local(starts, zone)) &&
        reminders.some((m) => Date.parse(starts) - 60000 * m < Date.now())
      )
        throw Error(
          "Reminder is in the past. Disable it or choose a later time.",
        );
      const patch = {
        title,
        branch,
        starts,
        ends,
        description: v("description"),
        location: v("location"),
        priority: priority ?? e?.priority ?? "Normal",
        status: e?.status ?? "Confirmed",
        visibility: viewers.mode,
        audience: audience ? viewers.ids : (e?.audience ?? []),
        selected_branches: audience ? [] : (e?.selected_branches ?? []),
        participants: e?.participants ?? [],
        reminders,
        all_day: allDay,
        offline_allowed:
          viewers.mode === "Organization" && (e?.offline_allowed ?? false),
      };
      if (e) {
        const delta = Object.fromEntries(
          Object.entries(patch).filter(([key, value]) => {
            const old = e[key as keyof EventRow];
            if (key === "starts" || key === "ends")
              return (
                allDay !== e.all_day ||
                local(String(old), zone) !== local(String(value), zone)
              );
            return JSON.stringify(old) !== JSON.stringify(value);
          }),
        );
        if (Object.keys(delta).length) await update(delta, v("scope"));
        return;
      }
      if (v("repeat"))
        await rows(
          db.rpc("create_event_series", {
            patch,
            frequency_name: v("repeat"),
            step_size: Number(v("interval")),
            days: f.getAll("weekday").map(Number),
            max_count: Number(v("count")),
            last_day: v("until") || null,
          }),
        );
      else await rows(db.from("events").insert({ ...patch, org: w.me.org }));
    });
  }
  return (
    <Modal
      title={
        mode === "delete"
          ? "Delete this event?"
          : mode === "details"
            ? "Event details"
            : e
              ? "Edit event"
              : "Create Event"
      }
      close={close}
    >
      {mode === "details" && e ? (
        <>
          <h2>{e.title}</h2>
          <p>
            {e.all_day
              ? "All day · " +
                dateOf(e.starts).toLocaleString() +
                " – " +
                dateOf(e.ends).minus({ days: 1 }).toLocaleString()
              : stamp(e.starts, zone) + " – " + stamp(e.ends, zone)}
          </p>
          <p>
            {e.priority === "Normal" ? "Normal" : "★ " + e.priority}
            {e.location && " · " + e.location}
          </p>
          <p className="preserve">{e.description}</p>
          <small>Created by {person(e.creator)}</small>
          {canEdit && (
            <small>
              Viewers ·{" "}
              {e.visibility === "Organization"
                ? "Everyone"
                : e.visibility === "Selected users"
                  ? e.audience.map(person).join(", ")
                  : "Restricted"}
            </small>
          )}
          <small>
            Reminder ·{" "}
            {e.reminders.length
              ? e.reminders.join(", ") + " min before"
              : "Off"}
            {e.series_id && " · Repeating"}
          </small>
          <footer>
            {canDelete && (
              <button disabled={busy} onClick={() => begin("delete")}>
                Delete
              </button>
            )}
            {canEdit && (
              <button
                className="primary"
                disabled={busy}
                onClick={() => begin("edit")}
              >
                Edit
              </button>
            )}
          </footer>
        </>
      ) : (
        <form className="event-form" onSubmit={save}>
          {scope}
          {mode === "delete" ? (
            <>
              <p>
                This event will be removed from the calendar for everyone who
                can currently view it.
              </p>
              <footer>
                <button
                  type="button"
                  onClick={() => {
                    freeze(undefined);
                    setMode("details");
                  }}
                >
                  Keep event
                </button>
                <button className="primary" disabled={busy}>
                  Delete
                </button>
              </footer>
            </>
          ) : (
            <>
              <Field name="Event title">
                <input
                  name="title"
                  required
                  maxLength={180}
                  autoFocus
                  defaultValue={e?.title}
                />
              </Field>
              <div className="pair">
                <Field name="Start">
                  <input
                    name="starts"
                    required
                    type={allDay ? "date" : "datetime-local"}
                    value={allDay ? start.slice(0, 10) : start}
                    onChange={(ev) => {
                      const val = ev.target.value;
                      if (!val) {
                        setStart("");
                        return;
                      }
                      setStart(allDay ? val + "T00:00" : val);
                      if (!manual)
                        setEnd(
                          DateTime.fromISO(val, { zone })
                            .plus(allDay ? { days: 1 } : { hours: 1 })
                            .toFormat("yyyy-MM-dd'T'HH:mm"),
                        );
                    }}
                  />
                </Field>
                <Field name="End">
                  <input
                    name="ends"
                    required
                    type={allDay ? "date" : "datetime-local"}
                    value={
                      allDay && end
                        ? (dateOf(end).minus({ days: 1 }).toISODate() ?? "")
                        : end
                    }
                    onChange={(ev) => {
                      setManual(true);
                      const val = ev.target.value;
                      setEnd(
                        allDay && val
                          ? dateOf(val)
                              .plus({ days: 1 })
                              .toFormat("yyyy-MM-dd'T'HH:mm")
                          : val,
                      );
                    }}
                  />
                </Field>
              </div>
              <label className="inline-check">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(ev) => {
                    const on = ev.target.checked;
                    setDay(on);
                    if (on && end && !end.endsWith("T00:00"))
                      setEnd(
                        dateOf(end)
                          .plus({ days: 1 })
                          .toFormat("yyyy-MM-dd'T'HH:mm"),
                      );
                    if (!on && !manual)
                      setEnd(
                        DateTime.fromISO(start, { zone })
                          .plus({ hours: 1 })
                          .toFormat("yyyy-MM-dd'T'HH:mm"),
                      );
                  }}
                />
                All day
              </label>
              <Field name="Priority">
                <select
                  value={
                    priority ??
                    (e && e.priority !== "Normal" ? "Important" : "Normal")
                  }
                  onChange={(ev) => choose(ev.target.value)}
                >
                  <option>Normal</option>
                  <option disabled={!canMark}>Important</option>
                </select>
              </Field>
              <Viewers
                creator={e?.creator}
                w={w}
                value={viewers}
                change={select}
              />
              <Field name="Location">
                <input name="location" defaultValue={e?.location} />
              </Field>
              <Field name="Description">
                <textarea name="description" defaultValue={e?.description} />
              </Field>
              <Reminder
                offsets={reminders}
                change={remind}
                start={
                  allDay ? dateOf(start) : DateTime.fromISO(start, { zone })
                }
              />
              {!e && <RecurrenceFields />}
              <footer>
                {error && <p role="alert">{error}</p>}
                <button type="button" onClick={close}>
                  Close
                </button>
                <button className="primary" disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </button>
              </footer>
            </>
          )}
        </form>
      )}
      {mode !== "edit" && error && <p role="alert">{error}</p>}
    </Modal>
  );
}
