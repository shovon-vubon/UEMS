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
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Create Event", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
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
  await page.goto("/reports");
  await expect(page.locator("table")).toBeVisible();
  await inspect("reports");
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
  await page.getByRole("button", { name: "Profile settings" }).click();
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
