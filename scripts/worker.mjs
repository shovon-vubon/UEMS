import { createClient } from "@supabase/supabase-js";
import push from "web-push";
const env = process.env;
const db = createClient(
  env.SUPABASE_INTERNAL_URL || env.VITE_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
push.setVapidDetails(
  env.VAPID_SUBJECT,
  env.VITE_VAPID_PUBLIC_KEY,
  env.VAPID_PRIVATE_KEY,
);
import { result, deliver } from "./delivery.mjs";
import { processDocument } from "./documents.mjs";
let retentionAt = 0;
const interval = Number(env.WORKER_INTERVAL_MS || 1000);
if (!Number.isFinite(interval) || interval < 100)
  throw Error("WORKER_INTERVAL_MS must be at least 100.");
const once = process.argv.includes("--once");
do {
  if (Date.now() >= retentionAt) {
    try {
      await result(db.rpc("clean_retained_data"));
      retentionAt = Date.now() + 86400000;
    } catch {
      retentionAt = Date.now() + 60000;
      console.error("Retention failed. Retrying in one minute.");
      if (once) process.exitCode = 1;
    }
  }
  let idle = true;
  try {
    const jobs = await result(db.rpc("claim_notifications", { batch: 1 }));
    for (const job of jobs) {
      await deliver(db, push.sendNotification.bind(push), job);
      idle = false;
    }
  } catch {
    console.error("Reminder processing failed. The lease permits retry.");
    if (once) process.exitCode = 1;
  }
  try {
    if (await processDocument(db)) idle = false;
  } catch {
    console.error("Document processing failed. The lease permits retry.");
    if (once) process.exitCode = 1;
  }
  if (once) break;
  if (idle) await new Promise((resolve) => setTimeout(resolve, interval));
} while (true);
