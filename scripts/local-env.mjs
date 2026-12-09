import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import push from "web-push";
const status = JSON.parse(
  execFileSync(
    process.platform === "win32" ? "cmd.exe" : "supabase",
    process.platform === "win32"
      ? ["/d", "/c", "supabase.cmd status -o json"]
      : ["status", "-o", "json"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ),
);
if (
  !status.API_URL ||
  !status.ANON_KEY ||
  !status.SERVICE_ROLE_KEY ||
  !["127.0.0.1", "localhost"].includes(new URL(status.API_URL).hostname)
)
  throw Error("Local Supabase keys unavailable.");
const vapid = push.generateVAPIDKeys();
const config = {
  VITE_SUPABASE_URL: status.API_URL,
  VITE_SUPABASE_ANON_KEY: status.ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY: status.SERVICE_ROLE_KEY,
  VITE_VAPID_PUBLIC_KEY: vapid.publicKey,
  VAPID_PRIVATE_KEY: vapid.privateKey,
  VAPID_SUBJECT: "mailto:admin@example.invalid",
  ADMIN_USERNAME: "workspace.admin",
  ADMIN_PASSWORD: randomBytes(24).toString("base64url"),
  DEMO_PASSWORD: randomBytes(24).toString("base64url"),
  NODE_ENV: "development",
  ORG_NAME: "Northfield Coordination Office",
};
writeFileSync(
  ".env",
  Object.entries(config)
    .map(([k, v]) => k + "=" + v)
    .join("\n"),
  { flag: "wx", mode: 0o600 },
);
console.log("Created private local environment.");
