import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import {
  profile,
  slug,
  deployment,
  androidConfig,
} from "../scripts/organization-config.mjs";
import { handleAccount } from "../supabase/functions/_shared/handler.mjs";

const org = JSON.parse(await readFile("deployments/5-sig-bn.json", "utf8"));
const ref = "abcdefghijklmnopqrst";
const key = (role, project = ref) =>
  "test." +
  Buffer.from(JSON.stringify({ role, ref: project })).toString("base64url") +
  ".test";
const target = {
  firebaseProject: "example-workspace",
  supabaseRef: ref,
  anonKey: key("anon"),
  vapidPublic: "B".repeat(87),
};

it("uses a separate widget identity and restricts public branding fields", () => {
  expect(profile.parse(org).androidPackage).toBe("org.uems.agenda.sig5");
  expect(slug.safeParse("../other").success).toBe(false);
  for (const change of [
    { androidPackage: "org.uems.agenda" },
    { serviceKey: "private" },
    { name: "<script>" },
  ])
    expect(profile.safeParse({ ...org, ...change }).success).toBe(false);
});

it("blocks accidental deployment to original sites and mismatched or privileged backends", () => {
  expect(deployment(target).env.VITE_SUPABASE_URL).toBe(
    "https://" + ref + ".supabase.co",
  );
  for (const change of [
    { firebaseProject: "uems-production-3d598" },
    { firebaseProject: "uems-calendar-pilot-3d598" },
    { supabaseRef: "mkfihroejvfigzahtqtj" },
    { anonKey: key("anon", "another") },
    { anonKey: key("service_role") },
    { secret: "private" },
  ])
    expect(() => deployment({ ...target, ...change })).toThrow();
});

it("only accepts the registered Android package and project", () => {
  const google = {
    project_info: { project_id: target.firebaseProject, project_number: "123" },
    client: [
      {
        client_info: {
          android_client_info: { package_name: org.androidPackage },
          mobilesdk_app_id: "1:123:android:ffff",
        },
        api_key: [{ current_key: "a".repeat(39) }],
      },
    ],
  };
  expect(
    androidConfig(google, target.firebaseProject, org.androidPackage),
  ).toContain("gcm_defaultSenderId");
  expect(() =>
    androidConfig(google, target.firebaseProject, "org.uems.agenda"),
  ).toThrow();
  expect(() =>
    androidConfig(google, "other-project", org.androidPackage),
  ).toThrow();
});

it("hosted sign-in fails closed when the login allowance is exhausted", async () => {
  const status = await handleAccount({
    input: { username: "fictional", password: "placeholder" },
    req: { url: "/api/login" },
    allowLogin: async () => false,
    send: (code) => code,
  });
  expect(status).toBe(429);
});

it("keeps shared hosted operations in sync with the tested worker and API libraries", async () => {
  for (const file of ["delivery", "documents", "session", "accounts"]) {
    const source = async (dir) =>
      (await readFile(dir + "/" + file + ".mjs", "utf8")).replaceAll(
        "\r\n",
        "\n",
      );
    expect(
      (await source("supabase/functions/_shared")).replace(
        'import { Buffer } from "node:buffer";\n',
        "",
      ),
    ).toBe(await source("scripts"));
  }
});
