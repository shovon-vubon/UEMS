import { DateTime } from "luxon";
import type { EventRow } from "../data";

export function eventPhase(
  event: Pick<EventRow, "starts" | "ends">,
  now: number,
) {
  if (Date.parse(event.ends) <= now) return "past";
  return Date.parse(event.starts) <= now ? "ongoing" : "upcoming";
}

export function eventsOnDay(events: EventRow[], slot: string, zone: string) {
  const start = DateTime.fromISO(slot, { zone }).startOf("day");
  const end = start.plus({ days: 1 });
  return events
    .filter(
      (event) =>
        !event.archived &&
        event.status !== "Cancelled" &&
        Date.parse(event.starts) < +end &&
        Date.parse(event.ends) > +start,
    )
    .sort(
      (a, b) =>
        Date.parse(a.starts) - Date.parse(b.starts) ||
        a.title.localeCompare(b.title),
    );
}

export function eventTime(event: EventRow, zone: string) {
  if (event.all_day) return "All day";
  const from = DateTime.fromISO(event.starts, { zone });
  const to = DateTime.fromISO(event.ends, { zone });
  const format = from.hasSame(to, "day") ? "HH:mm" : "d LLL HH:mm";
  return from.toFormat(format) + " \u2013 " + to.toFormat(format);
}
