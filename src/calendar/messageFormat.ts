export const defaultMessage =
  "Sir,\n\nAssalamu Alaikum.\n\nCmt of GOC on {date}\n\n{events}\n\nFor your kind info pl.\nRegards";
export const defaultEvent = "{time}: {title}{status}{details}";

export function formatEvent(
  template: string | null,
  event: Record<"time" | "title" | "status" | "details" | "number", string>,
) {
  return (template ?? defaultEvent).replace(
    /\{(time|title|status|details|number)\}/g,
    (_, key: keyof typeof event) => event[key],
  );
}

export function formatMessage(
  template: string | null,
  date: string,
  lines: string[],
) {
  const events = lines.length ? lines.join("\n\n") : "No events scheduled.";
  return (template ?? defaultMessage).replace(/\{(date|events)\}/g, (_, key) =>
    key === "date" ? date : events,
  );
}
