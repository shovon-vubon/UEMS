import { test, expect } from "@playwright/test";
test("viewport fits calendar, editing, settings and reports", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/calendar");
  await page
    .getByLabel("Username", { exact: true })
    .fill(process.env.ADMIN_USERNAME!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Calendar view")).toBeVisible();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  async function inspect(label: string) {
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    );
    expect(fits, label + " exceeds viewport").toBe(true);
    await page.screenshot({ path: info.outputPath(label + ".png") });
  }
  await inspect("calendar");
  await page.getByRole("button", { name: "New event", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await inspect("event-form");
  await page.keyboard.press("Escape");
  await page.goto("/settings");
  await expect(
    page.getByRole("button", { name: "Change password" }),
  ).toBeVisible();
  await inspect("settings");
  await page.goto("/reports");
  await expect(page.locator("table")).toBeVisible();
  await inspect("reports");
  expect(errors).toEqual([]);
});
