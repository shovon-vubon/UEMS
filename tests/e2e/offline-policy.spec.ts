import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
test("a separate organization caches only approved titles on an opted-in device", async ({
  request,
  page,
  context,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "The storage policy integration runs once.",
  );
  const url = process.env.VITE_SUPABASE_URL!,
    key = process.env.VITE_SUPABASE_ANON_KEY!;
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    throw Error("Local development environment required.");
  const suffix = Date.now().toString(36),
    username = "offline." + suffix,
    password = randomBytes(20).toString("hex");
  const root = await request.post("/api/login", {
    data: {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
    },
  });
  expect(root.status()).toBe(200);
  const session = await root.json();
  const org = await request.post("/api/organization", {
    headers: { Authorization: "Bearer " + session.access_token },
    data: {
      org_name: "Cache test " + suffix,
      username,
      password,
      display_name: "Cache test administrator",
    },
  });
  expect(org.status()).toBe(201);
  const { id } = await org.json();
  const login = await request.post("/api/login", {
    data: { username, password },
  });
  expect(login.status()).toBe(200);
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await db.auth.setSession(await login.json());
  expect(
    (await db.rpc("edit_organization",{item:id,expected_version:1,patch:{offline_minutes:5}}))
      .error,
  ).toBeNull();
  const b = await db
    .from("branches")
    .insert({ org: id, name: "Cache testing", color: "#335544" })
    .select()
    .single();
  expect(b.error).toBeNull();
  const subject = {
    org: id,
    branch: b.data!.id,
    starts: new Date(Date.now() + 300000).toISOString(),
    ends: new Date(Date.now() + 3900000).toISOString(),
    visibility: "Organization",
  };
  expect(
    (
      await db.from("events").insert([
        { ...subject, title: "Approved offline title", offline_allowed: true },
        {
          ...subject,
          title: "Online only confidential title",
          offline_allowed: false,
        },
      ])
    ).error,
  ).toBeNull();
  await page.goto("/settings");
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByLabel("Enable", { exact: true }).check();
  await expect
    .poll(() =>
      page.evaluate(() => Boolean(localStorage.getItem("offline-user"))),
    )
    .toBe(true);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await expect(page.getByText("Offline agenda", { exact: true })).toBeVisible();
  await context.setOffline(true);
  await page.goto("/agenda");
  await expect(page.getByText(/Approved offline title/)).toBeVisible();
  await expect(page.getByText(/Online only confidential title/)).toHaveCount(0);
  await context.setOffline(false);
  await page.goto("/agenda");
  await expect(
    page.getByText("Online only confidential title", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("offline-user")),
  ).toBeNull();
});
