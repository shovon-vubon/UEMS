import { DateTime } from "luxon";
import { test, expect } from "@playwright/test";
test("viewer can prepare and copy a daily calendar message", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/calendar");
  await page.getByLabel("Username", { exact: true }).fill("viewer.4");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Daily message" }).click();
  await page.getByLabel("Report date").fill("2099-02-10");
  const draft = page.getByLabel("Message text");
  await expect(draft).toHaveValue(
    /Sir,\n\nAssalamu Alaikum\.\n\nCmt of GOC on 10 Feb 2099 \(Tuesday\)/,
  );
  await expect(draft).toHaveValue(/For your kind info pl\.\nRegards$/);
  await draft.fill("");
  await draft.fill("Fictional daily report.");
  await page.getByRole("button", { name: "Copy text" }).click();
  await expect(page.getByText("Message copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "Fictional daily report.",
  );
  await page.evaluate(() => {
    window.open = (url) => {
      document.body.dataset.whatsappUrl = String(url);
      return null;
    };
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => {
        document.body.dataset.sharedText = text;
      },
    });
  });
  await draft.fill("Fictional update & reminder.");
  await page.getByRole("button", { name: "WhatsApp" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-whatsapp-url",
    "https://wa.me/?text=Fictional%20update%20%26%20reminder.",
  );
  await page.getByRole("button", { name: "Share…" }).click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-shared-text",
    "Fictional update & reminder.",
  );
});
test("switches all calendar views and ignores old branch filters", async ({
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
  await expect(page.getByPlaceholder("Search events")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Filters" })).toHaveCount(0);
  const count = await page.locator(".fc-event").count();
  expect(count).toBeGreaterThan(0);
  await page.addInitScript(() => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = function (key) {
      if (key.startsWith("branch-filter/"))
        throw Error("Obsolete filters read");
      return original.call(this, key);
    };
  });
  await page.reload();
  await expect(page.locator(".fc-event")).toHaveCount(count);
});

for (const role of ["member.3", "viewer.4"]) {
  test(
    role + " can list every appointment on a crowded date",
    async ({ page }) => {
      const day = DateTime.now().setZone("Asia/Dhaka").startOf("day");
      const names = ["Overnight", "All day", "Morning", "Afternoon", "Evening"];
      await page.route("**/rest/v1/events?*", async (route) => {
        const response = await route.fetch();
        const [sample] = await response.json();
        if (!sample) return route.fulfill({ response });
        const fixtures = [
          [-1, 2],
          [0, 24],
          [9, 10],
          [14, 15],
          [19, 20],
          [-2, 0],
        ].map(([start, end], index) => ({
          ...sample,
          id: "10000000-0000-4000-8000-00000000000" + index,
          title: names[index] ?? "Ended at midnight",
          status: "Confirmed",
          archived: false,
          priority: "Normal",
          all_day: index === 1,
          starts: day.plus({ hours: start }).toUTC().toISO(),
          ends: day.plus({ hours: end }).toUTC().toISO(),
        }));
        await route.fulfill({ response, json: fixtures.reverse() });
      });
      await page.goto("/calendar");
      await page.getByLabel("Username", { exact: true }).fill(role);
      await page
        .getByLabel("Password", { exact: true })
        .fill(process.env.DEMO_PASSWORD!);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      const cell = page.locator(
        '.fc-daygrid-day[data-date="' + day.toISODate() + '"]',
      );
      await expect(cell.locator(".fc-more-link")).toBeVisible();
      const dialog = page.getByRole("dialog");
      await cell.click({ position: { x: 4, y: 6 } });
      await expect(dialog.locator(".day-events strong")).toHaveText(names);
      await expect(dialog.locator(".create-actions")).toHaveCount(
        role === "viewer.4" ? 0 : 1,
      );
      await page.keyboard.press("Escape");
      await cell.locator(".fc-daygrid-day-number").click();
      await expect(dialog.locator(".day-events strong")).toHaveText(names);
      await expect(dialog.locator(".day-events button").nth(1)).toContainText(
        "All day",
      );
      await expect(dialog.locator(".day-events button").nth(2)).toContainText(
        "09:00 \u2013 10:00",
      );
      await page.keyboard.press("Escape");
      await cell.locator(".fc-event").first().click();
      await expect(dialog.locator(".day-events strong")).toHaveText(names);
      await dialog.getByText("Evening", { exact: true }).click();
      await expect(dialog).toContainText("Evening");
      await expect(dialog.locator(".day-events")).toHaveCount(0);
    },
  );
}
