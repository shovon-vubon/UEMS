import { test, expect } from "@playwright/test";
import { DateTime } from "luxon";

test("staff select viewers, retain restrictions, change reminders and remove an occurrence", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop",
    "Shared data path, mobile layout covered separately",
  );
  await page.goto("/agenda");
  await page.getByLabel("Username", { exact: true }).fill("member.3");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const plus = page.getByRole("button", { name: "Create", exact: true });
  await plus.press("Enter");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await plus.click();
  await page.getByRole("button", { name: "Create Event" }).click();
  const dialog = page.getByRole("dialog");
  const save = dialog.getByRole("button", { name: "Save", exact: true });
  const title = "Selected staff " + Date.now();
  await dialog.getByLabel("Event title").fill("    ");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("Enter an event title");
  await dialog.getByLabel("Event title").fill(title);
  const day = DateTime.now()
    .setZone("Asia/Dhaka")
    .plus({ days: 2 })
    .toISODate();
  await dialog.getByLabel("Start", { exact: true }).fill(day + "T10:30");
  await expect(dialog.getByLabel("End", { exact: true })).toHaveValue(
    day + "T11:30",
  );
  await dialog.getByLabel("End", { exact: true }).fill(day + "T10:30");
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("End time");
  await dialog.getByLabel("End", { exact: true }).fill(day + "T11:30");
  await dialog.getByLabel("Reminder amount").fill("17");
  await expect(dialog).toContainText("10:13");
  await dialog.locator("summary").click();
  await dialog.getByLabel("Find viewers").fill("viewer.4");
  const viewer = dialog.getByRole("checkbox", { name: /viewer.4/ });
  await viewer.check();
  await expect(dialog.getByLabel("Everyone")).not.toBeChecked();
  await viewer.uncheck();
  await save.click();
  await expect(dialog.getByRole("alert")).toContainText("Select viewers");
  await viewer.check();
  let submissions = 0;
  page.on("request", (r) => {
    if (
      r.method() === "POST" &&
      new URL(r.url()).pathname === "/rest/v1/events"
    )
      submissions++;
  });
  await save.evaluate((button: HTMLButtonElement) => {
    button.click();
    button.click();
  });
  await expect(dialog).toHaveCount(0);
  expect(submissions).toBe(1);
  const row = page.getByText(title, { exact: true });
  await row.click();
  await dialog.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(dialog.getByLabel("Everyone")).not.toBeChecked();
  await dialog.locator("summary").click();
  await expect(viewer).toBeChecked();
  await dialog.getByLabel("Reminder unit").selectOption("60");
  await dialog.getByLabel("Reminder amount").fill("2");
  await expect(dialog).toContainText("08:30");
  await dialog.getByLabel("All day").check();
  await dialog
    .getByLabel("End", { exact: true })
    .fill(DateTime.fromISO(day!).plus({ days: 1 }).toISODate()!);
  await save.click();
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await row.click();
  await expect(dialog).toContainText("All day");
  await expect(dialog).toContainText("120 min");
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Keep event" }).click();
  await expect(dialog).toContainText(title);
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await dialog.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(row).toHaveCount(0);
  await page.reload();
  await expect(plus).toBeVisible();
  await page.getByLabel("Go to date").fill(day!);
  for (const view of [
    "timeGridDay",
    "threeDay",
    "timeGridWeek",
    "dayGridMonth",
    "listWeek",
  ]) {
    await page.getByLabel("Calendar view").selectOption(view);
    await expect(page.getByText(title, { exact: false })).toHaveCount(0);
  }
});
