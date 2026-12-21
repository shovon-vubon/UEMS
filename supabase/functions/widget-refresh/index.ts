import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import { importPKCS8, SignJWT } from "npm:jose@5.10.0";
import { timingSafeEqual } from "node:crypto";
const project = Deno.env.get("UEMS_FIREBASE_PROJECT");
const packageName = Deno.env.get("UEMS_ANDROID_PACKAGE");
if (
  !project ||
  !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project) ||
  !packageName ||
  !/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName)
)
  throw Error("Invalid widget configuration");
const messagingUrl =
  "https://fcm.googleapis.com/v1/projects/" + project + "/messages:send";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
let cached: { value: string; until: number } | undefined;
async function bearer() {
  if (cached && cached.until > Date.now()) return cached.value;
  const sender = JSON.parse(atob(Deno.env.get("UEMS_WIDGET_SENDER")!));
  if (sender.project_id !== project) throw Error("Wrong widget sender project");
  const url = "https://oauth2.googleapis.com/token";
  const key = await importPKCS8(sender.private_key, "RS256");
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/firebase.messaging",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(sender.client_email)
    .setAudience(url)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(key);
  const response = await fetch(url, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) throw Error("sender");
  const token = await response.json();
  cached = {
    value: token.access_token,
    until: Date.now() + (token.expires_in - 120) * 1000,
  };
  return cached.value;
}
const reply = (status: number) => new Response(null, { status });
Deno.serve(async (req) => {
  if (req.method !== "POST") return reply(405);
  const route = new URL(req.url).pathname.split("/").pop();
  if (Number(req.headers.get("content-length") || 0) > 5000) return reply(413);
  try {
    if (route === "register") {
      const auth = req.headers.get("x-uems-authorization") || "";
      if (!/^Bearer [0-9a-f]{64}$/.test(auth)) return reply(401);
      const { address } = await req.json();
      if (
        typeof address !== "string" ||
        !/^[a-zA-Z0-9_:-]{32,4096}$/.test(address)
      )
        return reply(400);
      const { data, error } = await db.rpc("widget_register_push", {
        pair_code: auth.slice(7),
        address,
      });
      return reply(error ? 503 : data ? 204 : 403);
    }
    if (route === "validate") {
      // The gateway authenticates the project JWT. Only the delivery worker
      // may run this validation-only request, which has no recipient token.
      const token = Deno.env.get("WORKER_TOKEN");
      const encoder = new TextEncoder();
      const expected = encoder.encode("Bearer " + token);
      const supplied = encoder.encode(req.headers.get("x-uems-worker") || "");
      if (!token || supplied.length !== expected.length ||
          !timingSafeEqual(supplied, expected)) return reply(403);
      const probe = await fetch(messagingUrl, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + (await bearer()),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          validate_only: true,
          message: {
            topic: "uems_validation",
            data: { action: "refresh" },
            android: {
              priority: "normal",
              ttl: "300s",
              collapse_key: "agenda",
              restricted_package_name: packageName,
            },
          },
        }),
      });
      await probe.body?.cancel();
      return reply(probe.ok ? 204 : 502);
    }
    if (route !== "send") return reply(404);
    const { ticket } = await req.json();
    if (typeof ticket !== "string" || !/^[a-f0-9-]{36}$/.test(ticket))
      return reply(400);
    const { data, error } = await db.rpc("widget_claim_wake", { ticket });
    if (error) return reply(503);
    if (!data) return reply(403);
    const result = await fetch(messagingUrl, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + (await bearer()),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: data,
          data: { action: "refresh" },
          android: {
            priority: "normal",
            ttl: "300s",
            collapse_key: "agenda",
            restricted_package_name: packageName,
          },
        },
      }),
    });
    await result.body?.cancel();
    return reply(result.ok ? 204 : 502);
  } catch {
    return reply(500);
  }
});
