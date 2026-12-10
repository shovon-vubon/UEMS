import { test, expect } from "@playwright/test";
test("staff and administration portals share one session and version real records", async ({
  page,
  browser,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "The record lifecycle integration uses one desktop run.",
  );
  const suffix = Date.now().toString(36);
  await page.goto("/agenda");
  await page
    .getByLabel("Username", { exact: true })
    .fill(process.env.ADMIN_USERNAME!);
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.ADMIN_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page
    .getByRole("button", { name: "Administration", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Administration", exact: true })
    .getByRole("button", { name: "Records", exact: true })
    .click();
  await page.getByText("New record category", { exact: true }).click();
  await page.getByLabel("Category name").fill("Office notices " + suffix);
  await page
    .getByRole("button", { name: "Create category", exact: true })
    .click();
  await page
    .getByLabel("Record category")
    .selectOption({ label: "Office notices " + suffix });
  await page.getByLabel("Record title").fill("Open house " + suffix);
  await page.getByLabel("Record text").fill("Fictional opening hours");
  await page.getByRole("button", { name: "Create draft" }).click();
  const card = page
    .locator("article")
    .filter({ hasText: "Open house " + suffix });
  await card.getByRole("button", { name: "Publish", exact: true }).click();
  await expect(card).toContainText("Published");
  page.on("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(card).toContainText("Archived");
  await card.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(card).toContainText("Version 4");
  await card.getByText("Recent revisions").click();
  await expect(card.getByText(/Version 1 ·/)).toBeVisible();
  await page
    .getByRole("navigation", { name: "Administration", exact: true })
    .getByRole("button", { name: "Roles", exact: true })
    .click();
  await page
    .getByLabel("Account", { exact: true })
    .selectOption({ label: "Demo member 3" });
  await page.getByLabel("Scoped role").selectOption("auditor");
  await page.getByRole("button", { name: "Assign role", exact: true }).click();
  const assignment = page
    .locator("article")
    .filter({ hasText: "Demo member 3" })
    .filter({ has: page.getByRole("button", { name: "Revoke", exact: true }) });
  await expect(assignment).toBeVisible();
  const context = await browser.newContext({
    baseURL: new URL(page.url()).origin,
  });
  try {
    const staff = await context.newPage();
    await staff.goto("/admin/audit-logs");
    await staff.getByLabel("Username", { exact: true }).fill("member.3");
    await staff
      .getByLabel("Password", { exact: true })
      .fill(process.env.DEMO_PASSWORD!);
    await staff.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(
      staff.getByRole("heading", { name: "Audit Logs", exact: true }),
    ).toBeVisible();
    await assignment
      .getByRole("button", { name: "Revoke", exact: true })
      .click();
    await expect(
      staff.getByRole("heading", { name: "Your agenda", exact: true }),
    ).toBeVisible({ timeout: 40000 });
  } finally {
    await context.close();
  }
  await page.getByRole("button", { name: "Return to calendar" }).click();
  await expect(page.getByLabel("Calendar view")).toBeVisible();
});
