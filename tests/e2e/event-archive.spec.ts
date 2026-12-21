import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("past events remain on their dates until exported and approved", async ({
  page,
  request,
}, info) => {
  test.skip(info.project.name !== "desktop", "One local retention fixture.");
  const username = process.env.ADMIN_USERNAME!;
  const password = process.env.ADMIN_PASSWORD!;
  const login = await request.post("/api/login", {
    data: { username, password },
  });
  expect(login.ok()).toBe(true);
  const db = createClient(
    process.env.VITE_SUPABASE_URL!,
    process.env.VITE_SUPABASE_ANON_KEY!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const session = await db.auth.setSession(await login.json());
  expect(session.error).toBeNull();
  const branch = await db
    .from("branches")
    .select("org,id")
    .eq("active", true)
    .limit(1)
    .single();
  expect(branch.error).toBeNull();
  const title = "Fictional archive " + crypto.randomUUID().slice(0, 8);
  const day = "2001-04-19";
  const event = await db
    .from("events")
    .insert({
      org: branch.data!.org,
      branch: branch.data!.id,
      title,
      starts: day + "T10:00:00+06:00",
      ends: day + "T11:00:00+06:00",
      visibility: "Private",
      reminders: [],
    })
    .select("id")
    .single();
  expect(event.error).toBeNull();
  await db.auth.signOut({ scope: "local" });

  await page.goto("/calendar");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByLabel("Calendar view")).toBeVisible({
    timeout: 20000,
  });
  await page.goto("/calendar?day=" + day);
  await page.getByLabel("Calendar view").selectOption("listWeek");
  const past = page.locator(".fc .phase-past").filter({ hasText: title });
  await expect(past).toBeVisible({ timeout: 15000 });
  await page.getByLabel("Show past events").uncheck();
  await expect(past).toHaveCount(0);
  await page.getByLabel("Show past events").check();
  await expect(past).toBeVisible();

  await page.goto("/admin/organization");
  await page.getByLabel("Due for review only").check();
  const row = page.locator(".archive-entry").filter({ hasText: title });
  const approve = row.getByRole("button", { name: "Approve deletion" });
  await expect(approve).toBeDisabled({ timeout: 15000 });
  const download = page.waitForEvent("download");
  await row.getByRole("button", { name: "Export JSON" }).click();
  const file = await download;
  expect(await file.failure()).toBeNull();
  expect(file.suggestedFilename()).toContain(event.data!.id);
  await file.delete();
  await expect(approve).toBeEnabled();
  page.once("dialog", (dialog) => dialog.accept());
  await approve.click();
  await expect(row).toHaveCount(0);
  await page.getByLabel("Due for review only").uncheck();
  await expect(row).toContainText("Approved for scheduled cleanup", {
    timeout: 15000,
  });
});
