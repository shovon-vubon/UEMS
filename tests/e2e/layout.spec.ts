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
  await expect(page.getByRole("button", { name: "Filters" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "New event" })).toHaveCount(0);
  await expect(page.locator(".mobile-nav button")).toHaveText([
    "Calendar",
    "Tasks",
    "Notes",
    "Daily message",
  ]);
  await expect(page.locator("aside button")).toHaveText([
    "Administration",
    "Settings",
    "Sign out",
  ]);
  await expect(page.locator("aside .developer-credit")).toHaveText(
    "Dev By BA-12218 Capt Shovon 5 Sig Bn.",
  );
  await expect(page.locator(".staff-shortcuts")).toBeVisible();
  await expect(page.locator(".page-title")).toHaveCount(0);
  await expect(page.locator(".calendar-toolbar button")).toHaveCount(2);
  const past = page.getByRole("checkbox", { name: "Show past events" });
  await expect(past).toBeChecked();
  await past.uncheck();
  await expect(page.locator(".fc .phase-past")).toHaveCount(0);
  await past.check();
  await expect(page.locator(".date-controls b")).toHaveCount(0);
  const current = page.locator('.mobile-nav [aria-current="page"]');
  await expect(current).toHaveText(["Calendar"]);
  const shortcuts = page.locator(".staff-shortcuts");
  await shortcuts.getByText("Tasks", { exact: true }).click();
  await expect(current).toHaveText(["Tasks"]);
  await page.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByLabel("Deadline")).toBeVisible();
  await page.keyboard.press("Escape");
  const daily = shortcuts.getByRole("button", { name: "Daily message" });
  await daily.click();
  await expect(page.getByLabel("Report date")).toBeVisible();
  await expect(daily).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(current).toHaveText(["Tasks"]);
  await expect(page.locator(".page-title small")).toHaveCount(0);
  await shortcuts.getByText("Notes", { exact: true }).click();
  await expect(current).toHaveText(["Notes"]);
  const title = "Field visit " + Date.now();
  await page.getByRole("button", { name: "Add note" }).click();
  await page.getByLabel("Title", { exact: true }).fill(title);
  await page.getByLabel("Note", { exact: true }).fill("Bring checklist");
  await page.getByLabel("Pin to top").check();
  await page.getByRole("button", { name: "Save note" }).click();
  const card = page.getByRole("button", { name: new RegExp(title) });
  await expect(card).toBeVisible();
  await page.reload();
  await page.getByLabel("Search notes").fill(title);
  await card.click();
  await expect(page.getByLabel("Pin to top")).toBeChecked();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(card).toHaveCount(0);
  await expect(current).toHaveText(["Notes"]);
  await page.goBack();
  await expect(current).toHaveText(["Tasks"]);
  await shortcuts.getByText("Calendar", { exact: true }).click();
  await expect(current).toHaveText(["Calendar"]);
  await expect(page.getByLabel("Calendar view")).toBeVisible();
  const header = page.locator("header.top");
  await expect(header.locator("button")).toHaveCount(3);
  const theme = header.getByRole("button", { name: /Switch to .* mode/ });
  await expect(theme).toHaveCSS("border-top-width", "0px");
  const initial = await theme.getAttribute("aria-label");
  await theme.click();
  await expect(theme).not.toHaveAttribute("aria-label", initial!);
  await theme.click();
  await expect(theme).toHaveAttribute("aria-label", initial!);
  async function inspect(label: string) {
    const viewport = page.viewportSize()!;
    if (info.project.name === "mobile") {
      for (const width of [320, 360, 390, 412, 568]) {
        await page.setViewportSize({
          width,
          height: width === 320 ? 568 : 320,
        });
        expect(
          await page.evaluate(
            () =>
              document.documentElement.scrollWidth <=
              document.documentElement.clientWidth + 1,
          ),
          label + " exceeds " + width + "px",
        ).toBe(true);
      }
      await page.setViewportSize(viewport);
    }
    const fits = await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth + 1,
    );
    expect(fits, label + " exceeds viewport").toBe(true);
    await page.screenshot({ path: info.outputPath(label + ".png") });
  }
  await inspect("calendar");
  await page.getByRole("button", { name: "Add event" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Event title")).toBeVisible();
  await inspect("event-form");
  await page.keyboard.press("Escape");
  const cell = page.locator(".fc-daygrid-day:not(.fc-day-other)").nth(2);
  const selectedDay = await cell.getAttribute("data-date");
  await cell.click({ position: { x: 4, y: 6 } });
  await page.getByRole("button", { name: "Create Event", exact: true }).click();
  await expect(page.locator('input[name="starts"]')).toHaveValue(
    selectedDay + "T09:00",
  );
  await page.keyboard.press("Escape");
  await cell.locator(".fc-daygrid-day-number").press("Enter");
  await page.getByRole("button", { name: "Assign Task", exact: true }).click();
  await expect(page.getByLabel("Deadline")).toHaveValue(selectedDay + "T09:00");
  await inspect("task-form");
  await page.goto("/settings");
  await expect(
    page.getByRole("button", { name: "Change password" }),
  ).toBeVisible();
  await expect(page.getByText(/Set up authenticator/)).toHaveCount(0);
  await inspect("settings");
  await page.getByRole("button", { name: "Change password" }).click();
  const newPassword = page.getByLabel("New password");
  const showPassword = page.getByLabel("Show password");
  await expect(newPassword).toHaveAttribute("type", "password");
  await newPassword.fill("sample input");
  await showPassword.check();
  await expect(newPassword).toHaveAttribute("type", "text");
  await showPassword.uncheck();
  await expect(newPassword).toHaveAttribute("type", "password");
  await expect(newPassword).toHaveValue("sample input");
  await page.keyboard.press("Escape");
  await page.goto("/reports");
  await expect(page.locator("table")).toBeVisible();
  await inspect("reports");
  await page.goto("/admin/organization");
  const archive = page.getByRole("region", { name: "Event archive" });
  await expect(archive).toBeVisible({ timeout: 15000 });
  await expect(archive.getByText("Loading archive…")).toHaveCount(0);
  await expect(archive.getByRole("alert")).toHaveCount(0);
  await archive.getByLabel("Due for review only").check();
  await page.getByRole("button", { name: "Organization settings" }).click();
  await expect(
    page.getByLabel(/Months before event deletion review/),
  ).toHaveValue("12");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("Settings installs the web app using the browser prompt", async ({
  page,
}, info) => {
  await page.goto("/calendar");
  await page.getByLabel("Username", { exact: true }).fill("member.3");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Calendar view")).toBeVisible();
  await page.evaluate(() => {
    const event = Object.assign(
      new Event("beforeinstallprompt", { cancelable: true }),
      {
        prompt: async () => window.dispatchEvent(new Event("appinstalled")),
        userChoice: Promise.resolve({ outcome: "accepted" }),
      },
    );
    window.dispatchEvent(event);
  });
  const settings = page
    .locator("aside nav")
    .getByText("Settings", { exact: true });
  if (!(await settings.isVisible()))
    await page.getByRole("button", { name: "Toggle sidebar" }).click();
  await settings.click();
  await page.getByRole("button", { name: "Add to home screen" }).click();
  await expect(page.getByText("Installed on this device.")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add to home screen" }),
  ).toHaveCount(0);
  const widget = page.getByRole("button", { name: "Add calendar widget" });
  if (info.project.name === "mobile") {
    await expect(widget).toBeVisible();
    const ticket = "00000000-0000-4000-8000-000000000001";
    await page.route("**/rest/v1/rpc/begin_widget_setup", (route) =>
      route.fulfill({ json: ticket }),
    );
    await widget.click();
    await expect(
      page.getByRole("link", { name: "open it now" }),
    ).toHaveAttribute(
      "href",
      new RegExp("package=org\\.uems\\.agenda;.*S.ticket=" + ticket + ";end$"),
    );
  } else {
    await expect(widget).toHaveCount(0);
  }
});

test("theme button stays aligned on staff and administration screens", async ({
  page,
}) => {
  await page.goto("/calendar");
  await page
    .getByLabel("Username", { exact: true })
    .fill(process.env.ADMIN_USERNAME!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Calendar view")).toBeVisible();
  for (const route of ["/calendar", "/admin"]) {
    await page.goto(route);
    const header = page.locator("header.top");
    await expect(header.locator(".theme-switch")).toBeVisible();
    if (route === "/admin")
      await expect(header).toContainText("Administration");
    for (const width of [320, 390, 820, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      const offsets = await header.evaluate((bar) => {
        const icon = bar
          .querySelector(".theme-switch svg")!
          .getBoundingClientRect();
        const button = bar
          .querySelector(".theme-switch")!
          .getBoundingClientRect();
        const box = bar.getBoundingClientRect();
        return [
          box.right -
            button.right -
            parseFloat(getComputedStyle(bar).paddingRight),
          (box.top + box.bottom - icon.top - icon.bottom) / 2,
          (button.left + button.right - icon.left - icon.right) / 2,
        ];
      });
      for (const offset of offsets) expect(Math.abs(offset)).toBeLessThan(1);
    }
  }
});
