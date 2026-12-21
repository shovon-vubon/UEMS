import { z } from "zod";
import { validatePublicEnv } from "./public-env.mjs";

const label = z
  .string()
  .trim()
  .max(80)
  .regex(/^[\p{L}\p{M}\p{N} .,_()-]*$/u);
export const slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);
export const profile = z.strictObject({
  name: label.min(1),
  shortName: label.min(1).max(24),
  color: z.string().regex(/^#[a-f0-9]{6}$/i),
  crest: z.boolean().optional(),
  androidPackage: z.string().regex(/^org\.uems\.agenda\.[a-z][a-z0-9_]{1,40}$/),
  developer: label,
  unit: label,
});

export function deployment(input) {
  const target = z
    .strictObject({
      firebaseProject: z.string().regex(/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/),
      supabaseRef: z.string().regex(/^[a-z]{20}$/),
      anonKey: z.string().min(1),
      vapidPublic: z.string().min(1),
    })
    .parse(input);
  if (
    ["uems-production-3d598", "uems-calendar-pilot-3d598"].includes(
      target.firebaseProject,
    ) ||
    ["mkfihroejvfigzahtqtj", "sxhyrvkfvqrqvemaomaw"].includes(
      target.supabaseRef,
    )
  )
    throw Error("Existing deployments cannot be used for a new organization.");
  const env = {
    VITE_SUPABASE_URL: "https://" + target.supabaseRef + ".supabase.co",
    VITE_SUPABASE_ANON_KEY: target.anonKey,
    VITE_VAPID_PUBLIC_KEY: target.vapidPublic,
    VITE_HOSTED_API_ENABLED: "1",
  };
  validatePublicEnv(env);
  // The hosted functions use the Supabase JWT gateway and need an anon JWT.
  if (
    target.anonKey.split(".").length !== 3 ||
    JSON.parse(Buffer.from(target.anonKey.split(".")[1], "base64url")).ref !==
      target.supabaseRef
  )
    throw Error("A matching public anon JWT is required.");
  return { ...target, env };
}

export function androidConfig(google, project, packageName) {
  const app = google.client?.find(
    (c) => c.client_info?.android_client_info?.package_name === packageName,
  );
  const info = google.project_info;
  const id = app?.client_info?.mobilesdk_app_id;
  const key = app?.api_key?.[0]?.current_key;
  if (
    info?.project_id !== project ||
    !/^\d+$/.test(info.project_number) ||
    !/^1:\d+:android:[a-f0-9]+$/i.test(id || "") ||
    id.split(":")[1] !== info.project_number ||
    !/^[A-Za-z0-9_-]{30,60}$/.test(key || "")
  )
    throw Error("Firebase Android project or package mismatch.");
  return (
    "<resources>" +
    Object.entries({
      google_app_id: id,
      google_api_key: key,
      project_id: project,
      gcm_defaultSenderId: info.project_number,
    })
      .map(
        ([name, value]) =>
          '<string name="' +
          name +
          '" translatable="false">' +
          value +
          "</string>",
      )
      .join("") +
    "</resources>"
  );
}
