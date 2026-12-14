import { isIP } from "node:net";
import { randomUUID } from "node:crypto";
import { credentials } from "./session.mjs";
import http from "node:http";
import { createClient } from "@supabase/supabase-js";
import { service, createAccount, value } from "./accounts.mjs";
if (!process.env.VITE_SUPABASE_ANON_KEY) throw Error("Set the public Supabase key before starting the account API.");
const admin = service(),
  rates = new Map();
setInterval(() => {
  for (const [k, v] of rates) if (v.until < Date.now()) rates.delete(k);
}, 60000).unref();
function allow(key, max) {
  let v = rates.get(key);
  if (!v || v.until < Date.now()) {
    v = { count: 0, until: Date.now() + 60000 };
    rates.set(key, v);
  }
  return ++v.count <= max;
}
const server = http.createServer(async (req, res) => {
  const send = (code, obj) => {
    res.writeHead(code, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(obj));
  };
  try {
    if (req.method === "GET" && req.url === "/api/health")
      return send(200, { status: "ready" });
    if (
      req.method !== "POST" ||
      !req.headers["content-type"]?.startsWith("application/json")
    )
      return send(405, { error: "JSON POST required." });
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 16384)
        return send(413, { error: "Request too large." });
    }
    const input = JSON.parse(body);
    if (!input || Array.isArray(input) || typeof input !== "object")
      return send(400, { error: "Expected a JSON object." });
    if (req.url === "/api/login") {
      const parsed = credentials.safeParse(input);
      if (!parsed.success)
        return send(401, { error: "Check your username and password." });
      const name = parsed.data.username;
      const forwarded = req.headers["x-uems-client-ip"];
      const address =
        process.env.UEMS_TRUST_GATEWAY === "1" &&
        typeof forwarded === "string" &&
        isIP(forwarded)
          ? forwarded
          : req.socket.remoteAddress;
      if (!allow(address, 120) || !allow("user/" + name, 10))
        return send(429, { error: "Please try again in a minute." });
      const profile = await value(
        admin
          .from("profiles")
          .select("id,organizations!inner(active)")
          .eq("organizations.active", true)
          .eq("username", name)
          .eq("active", true)
          .maybeSingle(),
      );
      const email = profile
        ? (await admin.auth.admin.getUserById(profile.id)).data.user?.email
        : null;
      const client = createClient(
        process.env.SUPABASE_INTERNAL_URL || process.env.VITE_SUPABASE_URL,
        process.env.VITE_SUPABASE_ANON_KEY,
        { auth: { persistSession: false } },
      );
      const { data, error } = await client.auth.signInWithPassword({
        email: email || "unused@accounts.invalid",
        password: input.password,
      });
      if (error || !profile)
        return send(401, {
          error:
            "Check your username and password or contact your administrator.",
        });
      return send(200, {
        access_token: data.session.access_token,
        refresh_token: data.session.refresh_token,
      });
    }
    if (req.url === "/api/widget/setup") {
      if (typeof input.ticket !== "string" || !/^[a-f0-9-]{36}$/.test(input.ticket))
        return send(400, { error: "Invalid setup request." });
      const { data, error } = await admin.rpc("finish_widget_setup", { ticket: input.ticket });
      if (error) return send(400, { error: "Start widget setup again." });
      return send(200, { token: data });
    }
    if (req.url === "/api/widget") {
      const token = (req.headers.authorization || "").replace(/^Bearer /, "");
      if (!/^[a-f0-9]{64}$/.test(token))
        return send(401, { error: "Pair this device." });
      const month = input.monthOffset;
      if (month !== undefined && (!Number.isInteger(month) || Math.abs(month) > 1200))
        return send(400, { error: "Invalid calendar month." });
      const { data, error } = month === undefined
        ? await admin.rpc("widget_agenda", { device_token: token })
        : await admin.rpc("widget_month", { device_token: token, month_offset: month });
      if (!error) return send(200, data);
      if (error.code === "P0001" && error.message === "Device access expired")
        return send(403, { error: "Device access expired." });
      return send(503, { error: "Agenda temporarily unavailable." });
    }
    const {
      data: { user },
    } = await admin.auth.getUser(
      (req.headers.authorization || "").replace(/^Bearer /, ""),
    );
    if (!user) return send(401, { error: "Sign in again." });
    const scoped = createClient(
      process.env.SUPABASE_INTERNAL_URL || process.env.VITE_SUPABASE_URL,
      process.env.VITE_SUPABASE_ANON_KEY,
      {
        global: { headers: { Authorization: req.headers.authorization } },
        auth: { persistSession: false },
      },
    );
    const actor = await value(
      scoped
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .eq("active", true)
        .maybeSingle(),
    );
    if (!actor) return send(403, { error: "Verify your session and account access." });
    const fullAdmin = ["admin", "super"].includes(actor.role);
    if (actor.role === "viewer" || (!fullAdmin && !actor.permissions.includes("user.manage")))
      return send(403, { error: "Administrator access required." });
    if (
      req.url === "/api/organization" &&
      actor.role === "super" &&
      input.org_name?.trim()
    ) {
      const org = randomUUID();
      await createAccount(admin, {
        username: input.username,
        password: input.password,
        display_name: input.display_name,
        org,
        organization_name: input.org_name,
        actor: actor.id,
        role: "admin",
      });
      return send(201, { id: org });
    }
    if (
      req.url === "/api/accounts" &&
      ["admin", "editor", "member", "viewer"].includes(input.role)
    ) {
      if (
        !fullAdmin &&
        (!["member", "viewer"].includes(input.role) ||
          input.permissions?.length)
      )
        return send(403, { error: "Restricted role." });
      const id = await createAccount(admin, {
        ...input,
        org: actor.org,
        actor: actor.id,
        organization_name: null,
      });
      return send(201, { id });
    }
    if (
      req.url === "/api/reset" &&
      typeof input.password === "string" &&
      input.password.length >= 12 &&
      input.password.length <= 128
    ) {
      const target = await value(
        admin
          .from("profiles")
          .select("id,role,permissions")
          .eq("id", input.id)
          .eq("org", actor.org)
          .single(),
      );
      if (
        target.role === "super" ||
        (!fullAdmin &&
          (!["member", "viewer"].includes(target.role) ||
            target.permissions.length))
      )
        return send(403, { error: "Restricted account." });
      const { error } = await admin.auth.admin.updateUserById(target.id, {
        password: input.password,
      });
      if (error) throw error;
      await value(admin.rpc("reset_account_sessions", { target: target.id }));
      await value(
        admin.from("audit_logs").insert({
          org: actor.org,
          actor: actor.id,
          action: "Credential reset",
          entity: "profiles",
          record_id: target.id,
        }),
      );
      return send(200, { ok: true });
    }
    return send(404, { error: "Unavailable operation." });
  } catch {
    return send(400, {
      error: "Request failed. Check your entries and permissions.",
    });
  }
});
server.listen(
  Number(process.env.API_PORT || 4174),
  process.env.API_HOST || "127.0.0.1",
);
