import { expect, test } from "@playwright/test";

test("recurring appointment persists and synchronization reads stay scoped to the active screen", async ({
  page,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "Desktop collects the synchronization measurement once.",
  );
  const calls: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/rest/v1/"))
      calls.push(path.slice("/rest/v1/".length));
  });
  await page.goto("/agenda");
  await page.getByLabel("Username", { exact: true }).fill("editor.2");
  await page
    .getByLabel("Password", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("button", { name: "Create Event", exact: true }).click();
  const title = "Fictional monthly appointment " + Date.now().toString(36);
  await page.getByLabel("Event title").fill(title);
  await page.getByLabel("Enable reminder").uncheck();
  await page.getByLabel("Repeat", { exact: true }).selectOption("Monthly");
  await page.getByLabel("Maximum occurrences").fill("2");
  page.on("dialog", (d) => d.accept());
  calls.length = 0;
  const start = Date.now();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
  const elapsed = Date.now() - start;
  const summary = Object.fromEntries(
    [...new Set(calls)].map((k) => [k, calls.filter((c) => c === k).length]),
  );
  console.log(
    "Synchronization sample",
    JSON.stringify({ elapsedMs: elapsed, requests: summary }),
  );
  expect(calls).not.toContain("audit_logs");
  expect(calls).not.toContain("admin_records");
  await page.getByText(title, { exact: true }).first().click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  await page.getByLabel("Apply edit to").selectOption("Series");
  await page.getByLabel("Event title").fill(title + " revised");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(
    page.getByText(title + " revised", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByText(title + " revised", { exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByLabel("Delete from").selectOption("Series");
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Calendar view")).toBeVisible();
  await expect(page.getByText(title + " revised", { exact: true })).toHaveCount(
    0,
  );
});
