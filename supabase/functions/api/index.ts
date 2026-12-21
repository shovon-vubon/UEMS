import { createClient } from "@supabase/supabase-js";
import { handleAccount } from "../_shared/handler.mjs";
const url = Deno.env.get("SUPABASE_URL")!,
  anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const project = Deno.env.get("UEMS_FIREBASE_PROJECT");
if (!project || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project))
  throw Error("Set UEMS_FIREBASE_PROJECT");
const origins = [
  `https://${project}.web.app`,
  `https://${project}.firebaseapp.com`,
];
Deno.serve(async (request) => {
  const origin = request.headers.get("origin");
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" });
  const send = (status: number, body: unknown) =>
    Response.json(body, { status, headers });
  if (origin && !origins.includes(origin))
    return send(403, { error: "Unknown origin." });
  if (origin) headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  headers.set(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization, X-UEMS-Authorization",
  );
  if (request.method === "OPTIONS")
    return new Response(null, { status: 204, headers });
  const path = new URL(request.url).pathname;
  if (request.method === "GET" && path.endsWith("/api/health"))
    return send(200, { status: "ready" });
  if (
    request.method !== "POST" ||
    !request.headers.get("content-type")?.startsWith("application/json")
  )
    return send(405, { error: "JSON POST required." });
  try {
    const reader = request.body?.getReader();
    if (!reader) return send(400, { error: "Missing body." });
    const decoder = new TextDecoder();
    let size = 0,
      body = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 16384) {
        await reader.cancel();
        return send(413, { error: "Request too large." });
      }
      body += decoder.decode(value, { stream: true });
    }
    const input = JSON.parse(body + decoder.decode());
    const req = {
      url: path.endsWith("/api/widget/setup")
        ? "/api/widget/setup"
        : "/api/" + path.split("/").pop(),
      headers: {
        authorization: request.headers.get("x-uems-authorization") || "",
      },
    };
    return await handleAccount({
      admin,
      url,
      anonKey,
      req,
      input,
      send,
      allowLogin: async (name: string) => {
        const { data, error } = await admin.rpc("allow_hosted_login", {
          login: name,
        });
        return !error && data === true;
      },
    });
  } catch {
    return send(400, {
      error: "Request failed. Check your entries and permissions.",
    });
  }
});
