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
