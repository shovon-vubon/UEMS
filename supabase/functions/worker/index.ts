import { createClient } from "@supabase/supabase-js";

import { Buffer } from "node:buffer";
import { timingSafeEqual } from "node:crypto";
import { deliver, result } from "../_shared/delivery.mjs";

const db = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);
const secret = Buffer.from("Bearer " + Deno.env.get("WORKER_TOKEN"));

Deno.serve(async (req) => {
  const supplied = Buffer.from(req.headers.get("x-uems-worker") || "");
  if (
    req.method !== "POST" ||
    !Deno.env.get("WORKER_TOKEN") ||
    supplied.length !== secret.length ||
    !timingSafeEqual(supplied, secret)
  )
    return new Response(null, { status: 403 });
  try {
    const { default: push } = await import("web-push");
    push.setVapidDetails(
      Deno.env.get("VAPID_SUBJECT"),
      Deno.env.get("VAPID_PUBLIC_KEY"),
      Deno.env.get("VAPID_PRIVATE_KEY"),
    );
    const { processDocument } = await import("../_shared/documents.mjs");
    const jobs = await result(db.rpc("claim_notifications", { batch: 4 }));
    for (const job of jobs)
      await deliver(db, push.sendNotification.bind(push), job);
    const document = await processDocument(db);
    return Response.json({ processed: jobs.length, document });
  } catch {
    return new Response(null, { status: 503 });
  }
});
