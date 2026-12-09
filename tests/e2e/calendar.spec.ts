import { test, expect } from "@playwright/test";
test("switches all calendar views and preserves branch filters", async ({
  page,
}) => {
  await page.goto("/calendar");
  await page.getByLabel("Username", { exact: true }).fill("member.3");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  const view = page.getByLabel("Calendar view");
  await expect(view).toBeVisible();
  for (const [id, cls] of [
    ["timeGridDay", "timeGridDay"],
    ["threeDay", "threeDay"],
    ["timeGridWeek", "timeGridWeek"],
    ["listWeek", "listWeek"],
    ["dayGridMonth", "dayGridMonth"],
  ]) {
    await view.selectOption(id);
    await expect(page.locator(".fc-" + cls + "-view")).toBeVisible();
  }
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  const branch = page.getByLabel("GS Branch", { exact: true });
  await branch.uncheck();
  await page.reload();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await expect(page.getByLabel("GS Branch", { exact: true })).not.toBeChecked();
});
