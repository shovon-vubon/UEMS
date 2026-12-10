import { test, expect, type Page } from "@playwright/test";
const admin = process.env.ADMIN_USERNAME!,
  secret = process.env.ADMIN_PASSWORD!,
  demo = process.env.DEMO_PASSWORD!;
async function login(page: Page, user: string, password: string) {
  await page.goto("/agenda");
  await page.getByLabel("Username", { exact: true }).fill(user);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your agenda" }),
  ).toBeVisible();
  await expect(page.getByPlaceholder("Search events")).toBeVisible();
}
test("two authorized sessions collaborate, acknowledge, complete and sign out", async ({
  page,
  browser,
}, info) => {
  const suffix = Date.now().toString(36),
    title = "Calendar review " + suffix;
  await login(page, admin, secret);
  await page.goto("/branches");
  await page.getByRole("button", { name: "Create branch" }).click();
  await page.getByLabel("Branch name").fill("Planning " + suffix);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Planning " + suffix)).toBeVisible();
  await page.goto("/user-management");
  await page.getByRole("button", { name: "Create user" }).click();
  await page.getByLabel("Username", { exact: true }).fill("test." + suffix);
  await page.getByLabel("Display name").fill("Observer " + suffix);
  await page.getByLabel("Role", { exact: true }).selectOption("viewer");
  await page.getByLabel("New password").fill(demo);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Observer " + suffix)).toBeVisible();
  const member = await browser.newContext({
      baseURL: "http://127.0.0.1:5173",
      viewport: info.project.use.viewport,
    }),
    observer = await member.newPage();
  const edit = await browser.newContext({ baseURL: "http://127.0.0.1:5173" }),
    editor = await edit.newPage();
  editor.on("dialog", (d) => d.accept());
  try {
    await login(observer, "test." + suffix, demo);
    await login(editor, "editor.1", demo);
    await editor
      .getByRole("button", { name: "New event", exact: true })
      .click();
    await editor.getByLabel("Event title").fill(title);
    await editor
      .getByLabel("Visibility", { exact: true })
      .selectOption("Organization");
    await editor
      .getByLabel("Priority", { exact: true })
      .selectOption("Important");
    await editor.getByRole("button", { name: "Save event" }).click();
    await expect(observer.getByText(title, { exact: true })).toBeVisible({
      timeout: 15000,
    });
    await observer.getByText(title, { exact: true }).click();
    await expect(
      observer.getByRole("button", { name: "Edit", exact: true }),
    ).toHaveCount(0);
    await editor.getByText(title, { exact: true }).click();
    await editor.getByRole("button", { name: "Edit", exact: true }).click();
    await editor.getByLabel("Event title").fill(title + " revised");
    await editor.getByRole("button", { name: "Save event" }).click();
    await expect(
      observer
        .getByRole("dialog")
        .getByRole("heading", { name: title + " revised", exact: true }),
    ).toBeVisible({ timeout: 15000 });
    await observer.getByRole("button", { name: "Close", exact: true }).click();
    await page.goto("/tasks");
    await page.getByRole("button", { name: "Assign task" }).click();
    await page.getByLabel("Task title").fill("Review notes " + suffix);
    await page.getByLabel("Due", { exact: true }).fill("2027-12-12T12:00");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const task = page
      .locator("article")
      .filter({ hasText: "Review notes " + suffix });
    await task.getByRole("button", { name: "Complete" }).click();
    await expect(task).toContainText("Completed");
    await observer.goto("/settings");
    await observer.getByRole("button", { name: "Test notification" }).click();
    await observer.goto("/notifications");
    await expect(
      observer.getByText("Device test", { exact: true }),
    ).toBeVisible();
    await observer
      .locator("article")
      .filter({ hasText: "Device test" })
      .getByRole("button", { name: "Acknowledge", exact: true })
      .first()
      .click();
    await expect(observer.getByText(/Acknowledged/).first()).toBeVisible();
    await page.goto("/reports");
    await page
      .getByLabel("Report", { exact: true })
      .selectOption("Notification acknowledgements");
    await expect(
      page
        .locator("tr")
        .filter({ hasText: "Observer " + suffix })
        .filter({ hasText: "Device test" })
        .filter({ hasText: "Acknowledged" }),
    ).toBeVisible();
    await expect(
      page
        .locator("tr")
        .filter({ hasText: "Observer " + suffix })
        .filter({ hasText: "Device test" }),
    ).toContainText("In-app only", { timeout: 15000 });
    if (info.project.name === "mobile")
      await observer.getByRole("button", { name: "Toggle sidebar" }).click();
    await observer.getByRole("button", { name: "Sign out" }).click();
    await expect(
      observer.getByRole("heading", { name: "Sign in" }),
    ).toBeVisible();
    await observer.waitForURL("**/agenda");
    await observer.goto("/tasks");
    await expect(
      observer.getByRole("heading", { name: "Sign in" }),
    ).toBeVisible();
  } finally {
    await member.close();
    await edit.close();
  }
});
test("offline navigation recovers on reconnect", async ({ page, context }) => {
  await login(page, "viewer.4", demo);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect(page.getByPlaceholder("Search events")).toBeVisible();
  await context.setOffline(true);
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: /is offline$/ })).toBeVisible();
  await context.setOffline(false);
  await page.getByRole("link", { name: "Try again" }).click();
  await expect(page.getByPlaceholder("Search events")).toBeVisible();
});
