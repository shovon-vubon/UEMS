import { expect, it } from "vitest";
import { formatMessage, formatEvent } from "../src/calendar/messageFormat";

const event = {
  time: "0900-1000 Hr",
  title: "Meeting",
  status: " [Forecast]",
  details: " (Room A)",
  number: "1",
};
it("keeps the original daily message and empty-day wording", () => {
  expect(formatMessage(null, "Today", [formatEvent(null, event)])).toBe(
    "Sir,\n\nAssalamu Alaikum.\n\nCmt of GOC on Today\n\n0900-1000 Hr: Meeting [Forecast] (Room A)\n\nFor your kind info pl.\nRegards",
  );
  expect(formatMessage("{events}", "Today", [])).toBe("No events scheduled.");
});
it("formats each event without expanding placeholders in user content", () => {
  const line = formatEvent("{number}. {title}", {
    ...event,
    title: "Meeting {date} $&",
  });
  expect(
    formatMessage("Plan {date}\n{events}", "Today", [line, "2. Lunch"]),
  ).toBe("Plan Today\n1. Meeting {date} $&\n\n2. Lunch");
});
