import { it, expect } from "vitest";
import { DateTime } from "luxon";
import { utc, local, csvCell, taskStatus, type Task } from "../src/data";
it("round trips Dhaka midnight across the UTC day boundary", () => {
  const value = utc("2026-12-08T00:05", "Asia/Dhaka")!;
  expect(value).toBe("2026-12-07T18:05:00.000Z");
  expect(local(value, "Asia/Dhaka")).toBe("2026-12-08T00:05");
});
it("maintains local time across a weekly DST change", () => {
  const date = DateTime.fromISO("2026-03-04T09:00", {
    zone: "America/New_York",
  });
  expect(date.plus({ weeks: 1 }).hour).toBe(9);
  expect(date.plus({ weeks: 1 }).diff(date, "hours").hours).toBe(167);
});
it("derives overdue from completion and deadline", () => {
  const t = { due: "2020-01-01", status: "Pending" } as Task;
  expect(taskStatus(t)).toBe("Overdue");
  expect(taskStatus({ ...t, status: "Completed" })).toBe("Completed");
});
it("escapes formula and quotation characters in exports", () => {
  expect(csvCell(" =A1")).toBe('"\' =A1"');
  expect(csvCell('A"B')).toBe('"A""B"');
});

it("gives a permission message without exposing database detail", async () => {
  const { rows } = await import("../src/data");
  await expect(rows(Promise.resolve({ data: null, error: { code: "42501", message: "internal details" } })))
    .rejects.toThrow("You do not have permission");
});

it("rejects a local wall time skipped by daylight saving", () => {
  expect(() => utc("2026-03-08T02:30", "America/New_York")).toThrow(/valid local time/);
});
