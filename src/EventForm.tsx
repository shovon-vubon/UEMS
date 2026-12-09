import { useState, type FormEvent } from "react";
import { DateTime } from "luxon";
import { Field, Modal } from "./common";
import {
  db,
  rows,
  stamp,
  utc,
  local,
  changeEvent,
  editable,
  admin,
  states,
  priorities,
  type Workspace,
  type EventRow,
} from "./data";
export default function EventForm({
  w,
  event: current,
  date,
  close,
  refresh,
}: {
  w: Workspace;
  event?: EventRow;
  date: string;
  close: () => void;
  refresh: () => void;
}) {
  const [baseline, setBaseline] = useState<EventRow>();
  const e = baseline ?? current;
  const zone = w.org.timezone,
    initial = e ? local(e.starts, zone) : date.slice(0, 10) + "T09:00";
  const [edit, setEdit] = useState(!e),
    [copy, setCopy] = useState(false),
    [error, err] = useState(""),
    [busy, wait] = useState(false);
  const [visibility, vis] = useState(
    e?.visibility ||
      (w.me.role === "member" ? "Private" : w.org.default_visibility),
  );
  const can = !current || editable(w, current),
    branches = w.branches.filter(
      (b) =>
        b.active &&
        (admin(w.me) ||
          visibility === "Private" ||
          w.members.some((m) => m.person === w.me.id && m.branch === b.id)),
    );
  async function act(fn: () => Promise<unknown>, exit = true) {
    wait(true);
    err("");
    try {
      await fn();
      refresh();
      if (exit) close();
    } catch (x) {
      err((x as Error).message);
    } finally {
      wait(false);
    }
  }
  function save(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget),
      v = (k: string) => String(f.get(k) || "");
    void act(async () => {
      const allDay = f.has("all_day");
      const starts = allDay
          ? DateTime.fromISO(v("starts"), { zone })
              .startOf("day")
              .toUTC()
              .toISO()
          : utc(v("starts"), zone),
        ends = allDay
          ? DateTime.fromISO(v("ends"), { zone })
              .startOf("day")
              .plus({ days: 1 })
              .toUTC()
              .toISO()
          : utc(v("ends"), zone);
      if (!starts || !ends || ends <= starts)
        throw Error("End time must follow the start time.");
      const branch = v("branch");
      if (
        w.events.some(
          (x) =>
            x.id !== e?.id &&
            x.branch === branch &&
            !x.archived &&
            x.status !== "Cancelled" &&
            Date.parse(x.starts) < Date.parse(ends) &&
            Date.parse(x.ends) > Date.parse(starts),
        ) &&
        !confirm("Another event overlaps this time. Save anyway?")
      )
        throw Error("Choose another time.");
      const offsets = f.getAll("reminders").map(Number);
      if (v("custom_reminder")) {
        const fire = utc(v("custom_reminder"), zone);
        if (!fire || fire > starts)
          throw Error("Select a reminder time before the event.");
        offsets.push(
          Math.round((Date.parse(starts) - Date.parse(fire)) / 60000),
        );
      }
      const patch = {
        title: v("title").trim(),
        branch,
        starts,
        ends,
        description: v("description"),
        location: v("location"),
        priority: v("priority"),
        status: v("status"),
        visibility,
        participants: f.getAll("participants").map(String),
        audience: f.getAll("people").map(String),
        selected_branches: f.getAll("branches").map(String),
        reminders:
          v("status") === "Forecast" && !f.has("forecast_reminders")
            ? []
            : Array.from(new Set(offsets)),
        all_day: f.has("all_day"),
        offline_allowed:
          visibility === "Organization" && f.has("offline_allowed"),
      };
      if (!copy && e) return changeEvent(e, patch);
      const count = Number(v("count") || 1),
        step = Number(v("repeat"));
      const series_id = step && count > 1 ? crypto.randomUUID() : null;
      await rows(
        db.from("events").insert(
          Array.from({ length: step ? count : 1 }, (_, i) => ({
            ...patch,
            org: w.me.org,
            series_id,
            starts: DateTime.fromISO(starts, { zone })
              .plus({ days: i * step })
              .toUTC()
              .toISO(),
            ends: DateTime.fromISO(ends, { zone })
              .plus({ days: i * step })
              .toUTC()
              .toISO(),
          })),
        ),
      );
    });
  }
  return (
    <Modal
      title={edit ? (e && !copy ? "Edit event" : "New event") : "Event details"}
      close={close}
    >
      {error && <p role="alert">{error}</p>}
      {!edit && e ? (
        <>
          <small>{w.branches.find((b) => b.id === e.branch)?.name}</small>
          <h2>{e.title}</h2>
          <p>
            {stamp(e.starts, zone)} – {stamp(e.ends, zone)}
          </p>
          <p>
            {e.status} · {e.priority} · {e.visibility}
          </p>
          <p>{e.location}</p>
          <p>
            Duration{" "}
            {Math.round((Date.parse(e.ends) - Date.parse(e.starts)) / 60000)}{" "}
            minutes
          </p>
          <p>
            Participants{" "}
            {w.people
              .filter((p) => e.participants.includes(p.id))
              .map((p) => p.display_name)
              .join(", ") || "None"}
          </p>
          <p className="preserve">{e.description}</p>
          <p>
            Organizer · {w.people.find((p) => p.id === e.creator)?.display_name}
          </p>
          <p>
            Reminders · {e.reminders.join(", ") || "None"}{" "}
            {e.reminders.length ? "minutes before" : ""}
          </p>
          <p>
            Updated {stamp(e.updated, zone)} · version {e.version}
          </p>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              const at = String(new FormData(ev.currentTarget).get("at"));
              void act(() =>
                rows(
                  db.from("personal_reminders").insert({
                    org: w.me.org,
                    event_id: e.id,
                    fire_at: utc(at, zone),
                  }),
                ),
              );
            }}
          >
            <Field name="Personal reminder">
              <input name="at" type="datetime-local" required />
            </Field>
            <button disabled={busy}>Set reminder</button>
          </form>
          {can && (
            <footer>
              <button
                onClick={() => {
                  setBaseline(current);
                  vis(current!.visibility);
                  setEdit(true);
                }}
              >
                Edit
              </button>
              <button
                onClick={() => {
                  setBaseline(current);
                  vis(current!.visibility);
                  setCopy(true);
                  setEdit(true);
                }}
              >
                Duplicate
              </button>
              {e.status === "Forecast" && (
                <button
                  onClick={() =>
                    void act(() => changeEvent(e, { status: "Confirmed" }))
                  }
                >
                  Confirm event
                </button>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Cancel this event?") &&
                  void act(() => changeEvent(e, { status: "Cancelled" }))
                }
              >
                Cancel event
              </button>
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    e.archived ? "Restore this event?" : "Archive this event?",
                  ) && void act(() => changeEvent(e, { archived: !e.archived }))
                }
              >
                {e.archived ? "Restore" : "Archive"}
              </button>
            </footer>
          )}
        </>
      ) : (
        <form onSubmit={save}>
          <Field name="Event title">
            <input
              name="title"
              defaultValue={e?.title}
              required
              maxLength={180}
              autoFocus
            />
          </Field>
          <div className="pair">
            {["starts", "ends"].map((k, i) => (
              <Field key={k} name={(i ? "End" : "Start") + " · " + zone}>
                <input
                  name={k}
                  type="datetime-local"
                  required
                  defaultValue={
                    i
                      ? e
                        ? local(
                            e.all_day
                              ? new Date(Date.parse(e.ends) - 1).toISOString()
                              : e.ends,
                            zone,
                          )
                        : initial.slice(0, 11) + "10:00"
                      : initial
                  }
                />
              </Field>
            ))}
          </div>
          <label>
            <input type="checkbox" name="all_day" defaultChecked={e?.all_day} />{" "}
            All day
          </label>
          <div className="pair">
            <Field name="Visibility">
              <select value={visibility} onChange={(v) => vis(v.target.value)}>
                {[
                  "Branch",
                  "Organization",
                  "Selected users",
                  "Selected branches",
                  "Private",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field name="Branch">
              <select required name="branch" defaultValue={e?.branch}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {visibility === "Selected users" && (
            <Field name="Recipients">
              <select
                name="people"
                multiple
                required
                defaultValue={e?.audience}
              >
                {w.people
                  .filter((p) => p.active)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.display_name}
                    </option>
                  ))}
              </select>
            </Field>
          )}
          {visibility === "Selected branches" && (
            <Field name="Visible to branches">
              <select
                name="branches"
                multiple
                required
                defaultValue={e?.selected_branches}
              >
                {w.branches.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="pair">
            <Field name="Priority">
              <select name="priority" defaultValue={e?.priority}>
                {priorities.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
            <Field name="Status">
              <select name="status" defaultValue={e?.status || "Confirmed"}>
                {states.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field name="Participants">
            <select multiple name="participants" defaultValue={e?.participants}>
              {w.people
                .filter((p) => p.active)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.display_name}
                  </option>
                ))}
            </select>
          </Field>
          <Field name="Location">
            <input name="location" defaultValue={e?.location} />
          </Field>
          <Field name="Description">
            <textarea name="description" defaultValue={e?.description} />
          </Field>
          {visibility === "Organization" && w.org.offline_minutes > 0 && (
            <label>
              <input
                type="checkbox"
                name="offline_allowed"
                defaultChecked={e?.offline_allowed}
              />{" "}
              Allow non-sensitive title and time in offline agendas
            </label>
          )}
          <details>
            <summary>Reminder and repeat settings</summary>
            <label>
              <input
                type="checkbox"
                name="forecast_reminders"
                defaultChecked={
                  e?.status === "Forecast" && !!e.reminders.length
                }
              />{" "}
              Send reminders while tentative
            </label>
            <Field name="Remind recipients (minutes before)">
              <select
                multiple
                name="reminders"
                defaultValue={(e?.reminders || w.org.default_reminders).map(
                  String,
                )}
              >
                {Array.from(
                  new Set([
                    0,
                    5,
                    10,
                    15,
                    30,
                    60,
                    120,
                    1440,
                    2880,
                    10080,
                    ...(e?.reminders || []),
                  ]),
                )
                  .sort((a, b) => a - b)
                  .map((n) => (
                    <option key={n}>{n}</option>
                  ))}
              </select>
            </Field>
            <Field name="Additional reminder date and time">
              <input type="datetime-local" name="custom_reminder" />
            </Field>
            {(!e || copy) && (
              <div className="pair">
                <Field name="Repeat">
                  <select name="repeat">
                    <option value="0">Once</option>
                    <option value="1">Daily</option>
                    <option value="7">Weekly</option>
                  </select>
                </Field>
                <Field name="Occurrences">
                  <input
                    name="count"
                    type="number"
                    min="1"
                    max="104"
                    defaultValue="4"
                  />
                </Field>
              </div>
            )}
          </details>
          <footer>
            <button type="button" onClick={close}>
              Close
            </button>
            <button disabled={busy} className="primary">
              Save event
            </button>
          </footer>
        </form>
      )}
    </Modal>
  );
}
