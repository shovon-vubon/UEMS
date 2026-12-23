import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { createHmac, randomBytes } from "node:crypto";
function totp(secret: string) {
  let bits = "";
  for (const c of secret.replace(/=+$/, ""))
    bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
      .indexOf(c)
      .toString(2)
      .padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((v) => parseInt(v, 2)));
  const t = Buffer.alloc(8);
  t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(t).digest(),
    i = h[19] & 15;
  return ((h.readUInt32BE(i) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
test("TOTP protects direct data reads and widget access can be revoked", async ({
  request,
}, info) => {
  test.skip(
    info.project.name === "mobile",
    "Provider checks run once per project.",
  );
  const url = process.env.VITE_SUPABASE_URL!,
    key = process.env.VITE_SUPABASE_ANON_KEY!;
  if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname))
    throw Error("Requires a local test project.");
  const client = () =>
      createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      }),
    a = client(),
    b = client();
  async function login(username: string, password: string) {
    const r = await request.post("/api/login", {
      data: { username, password },
    });
    expect(r.status()).toBe(200);
    return r.json();
  }
  const root = await login(
    process.env.ADMIN_USERNAME!,
    process.env.ADMIN_PASSWORD!,
  );
  const username = "mfa." + Date.now().toString(36),
    password = randomBytes(24).toString("hex");
  const account = await request.post("/api/accounts", {
    headers: { Authorization: "Bearer " + root.access_token },
    data: {
      username,
      display_name: "Authenticator test",
      role: "viewer",
      password,
    },
  });
  expect(account.status()).toBe(201);
  const { id } = await account.json();
  try {
    await a.auth.setSession(await login(username, password));
    await b.auth.setSession(await login(username, password));
    const factor = await a.auth.mfa.enroll({ factorType: "totp" });
    expect(factor.error?.message).toBeUndefined();
    const verified = await a.auth.mfa.challengeAndVerify({
      factorId: factor.data!.id,
      code: totp(factor.data!.totp.secret),
    });
    expect(verified.error?.message).toBeUndefined();
    const restricted = await b.from("events").select("id");
    expect(restricted.error).toBeNull();
    expect(restricted.data).toEqual([]);
    const publicEvents = await a.from("events").select("id").limit(1);
    expect(publicEvents.data?.length).toBe(1);
    const pair = await a.rpc("pair_widget");
    expect(pair.error).toBeNull();
    const setup = await a.rpc("begin_widget_setup");
    expect(setup.error).toBeNull();
    const redeem = () =>
      request.post("/api/widget/setup", { data: { ticket: setup.data } });
    const connected = await redeem();
    expect(connected.status()).toBe(200);
    expect((await redeem()).status()).toBe(400);
    const headers = {
      Authorization: "Bearer " + (await connected.json()).token,
    };
    const r = await request.post("/api/widget", { headers, data: {} });
    expect(r.status()).toBe(200);
    expect(Array.isArray((await r.json()).events)).toBe(true);
    const month = await request.post("/api/widget", {
      headers,
      data: { monthOffset: 1 },
    });
    expect(month.status()).toBe(200);
    const grid = await month.json();
    expect(grid.month).toMatch(/^\d{4}-\d{2}-01$/);
    expect(typeof grid.days).toBe("object");

    await a.rpc("revoke_widget");
    expect(
      (await request.post("/api/widget", { headers, data: {} })).status(),
    ).toBe(403);
  } finally {
    const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
      auth: { persistSession: false },
    });
    await service.auth.admin.deleteUser(id);
    await a.auth.signOut();
    await b.auth.signOut();
  }
});

test("tenant MFA policy permits bootstrap and requires verification for administration", async ({
  request,
  page,
}, info) => {
  test.skip(info.project.name === "mobile", "The Auth integration runs once.");
  const url = process.env.VITE_SUPABASE_URL!;
  const service = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const root = await request.post("/api/login", {
    data: {
      username: process.env.ADMIN_USERNAME,
      password: process.env.ADMIN_PASSWORD,
    },
  });
  expect(root.status()).toBe(200);
  const username = "policy." + Date.now().toString(36);
  const password = randomBytes(24).toString("hex");
  const org = await request.post("/api/organization", {
    headers: { Authorization: "Bearer " + (await root.json()).access_token },
    data: {
      org_name: "Fictional enrollment",
      username,
      password,
      display_name: "Fixture administrator",
    },
  });
  expect(org.status()).toBe(201);
  const { id } = await org.json();
  expect(
    (
      await service
        .from("organizations")
        .update({ privileged_mfa_required: true })
        .eq("id", id)
        .select("id")
        .single()
    ).error,
  ).toBeNull();
  expect(
    (
      await request.post("/api/login", {
        data: { username, password: "fictional-wrong-password" },
      })
    ).status(),
  ).toBe(401);
  const login = await request.post("/api/login", {
    data: { username, password },
  });
  const session = await login.json();
  const client = createClient(url, process.env.VITE_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
  });
  await client.auth.setSession(session);
  expect((await client.rpc("privileged_mfa_required")).data).toBe(true);
  expect((await client.from("organizations").select("id")).data).toEqual([]);
  expect(
    (
      await request.post("/api/accounts", {
        headers: { Authorization: "Bearer " + session.access_token },
        data: {},
      })
    ).status(),
  ).toBe(403);
  const factor = await client.auth.mfa.enroll({ factorType: "totp" });
  expect(factor.error).toBeNull();
  expect(
    (
      await client.auth.mfa.challengeAndVerify({
        factorId: factor.data!.id,
        code: totp(factor.data!.totp.secret),
      })
    ).error,
  ).toBeNull();
  expect((await client.from("organizations").select("id")).data).toEqual([
    { id },
  ]);
  const { data: verified } = await client.auth.getSession();
  const branch = await service
    .from("branches")
    .insert({ org: id, name: "Fictional team", color: "#123456" })
    .select("id")
    .single();
  expect(branch.error).toBeNull();
  const appointment = await service
    .from("events")
    .insert({
      org: id,
      creator: verified.session!.user.id,
      branch: branch.data!.id,
      title: "Outside calendar range",
      starts: "2031-02-01T09:00Z",
      ends: "2031-02-01T10:00Z",
      visibility: "Organization",
    })
    .select("id")
    .single();
  expect(appointment.error).toBeNull();
  // The most recently delivered notice belongs on the last page by event date.
  const past = await service
    .from("events")
    .insert({
      org: id,
      creator: verified.session!.user.id,
      branch: branch.data!.id,
      title: "Past appointment",
      starts: "2025-01-01T20:00Z",
      ends: "2025-01-01T21:00Z",
      visibility: "Organization",
    })
    .select("id")
    .single();
  expect(past.error).toBeNull();
  const receipts = Array.from({ length: 56 }, (_, i) => ({
    event_id: i === 55 ? null : i === 0 ? past.data!.id : appointment.data!.id,
    org: id,
    person: verified.session!.user.id,
    kind: "Fixture page " + i,
    due: new Date(Date.now() - i * 1000).toISOString(),
    available: new Date().toISOString(),
    state: "In-app only",
    dedup: crypto.randomUUID(),
  }));
  expect(
    (await service.from("notifications").insert(receipts)).error,
  ).toBeNull();
  await page.addInitScript((activeSession) => {
    sessionStorage.setItem("uems.auth", JSON.stringify(activeSession));
  }, verified.session);
  await page.goto("/notifications");
  await expect(page.locator(".notice-row")).toHaveCount(50);
  await expect(
    page.getByRole("button", { name: "Notifications, 5 unread" }),
  ).toHaveCount(1);
  const newest = page.locator(".notice-row").first();
  await expect(newest).toContainText("01 Feb 2031");
  await expect(newest).toContainText("15:00");
  await expect(newest).toContainText("16:00");
  await expect(
    page.getByRole("heading", { name: "01 Feb 2031" }),
  ).toBeVisible();
  await expect(newest.locator("small")).toHaveText("Fixture page 1");
  await newest.click();
  await expect(page.getByRole("dialog")).toContainText(
    "Outside calendar range",
  );
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.locator(".notice-row")).toHaveCount(5);
  await expect(
    page.getByRole("heading", { name: "02 Jan 2025" }),
  ).toBeVisible();
  await expect(page.locator(".notice-row").last()).toContainText(
    "Past appointment",
  );
  await expect(
    page.getByRole("button", { name: "Notifications, 0 unread" }),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.locator(".notice-row")).toHaveCount(50);
  expect(
    (
      await service
        .from("profiles")
        .update({ active: false })
        .eq("id", verified.session!.user.id)
        .select("id")
        .single()
    ).error,
  ).toBeNull();
  expect((await client.from("organizations").select("id")).data).toEqual([]);
  expect(
    (
      await request.post("/api/login", { data: { username, password } })
    ).status(),
  ).toBe(401);
  await client.auth.signOut();
});
