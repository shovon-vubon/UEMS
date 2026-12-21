import {
  appendFile,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "@playwright/test";
import {
  deployment,
  androidConfig,
  profile,
  slug,
} from "./organization-config.mjs";

const [action, id, confirmation] = process.argv.slice(2);
if (
  !["preview", "build", "deploy", "provision"].includes(action) ||
  !slug.safeParse(id).success
)
  throw Error(
    "Use npm run organization -- preview|build|deploy|provision <slug> [firebase-project]",
  );
const read = (path) => readFile(path, "utf8");
const json = async (path) => JSON.parse(await read(path));
const brand = profile.parse(await json("deployments/" + id + ".json"));
const privateDir = join(".uems-private", id);
const preview = action === "preview";
const target = preview
  ? null
  : deployment(await json(join(privateDir, "target.json")));
const project = target?.firebaseProject;
if (["deploy", "provision"].includes(action) && project !== confirmation)
  throw Error("Repeat the selected Firebase project ID as the last argument.");
if (action === "provision") {
  const { createClient } = await import("@supabase/supabase-js");
  const { createAccount } = await import("./accounts.mjs");
  const {
    SUPABASE_SERVICE_ROLE_KEY: key,
    ADMIN_USERNAME: username,
    ADMIN_PASSWORD: password,
  } = process.env;
  if (!key || !username || !password)
    throw Error(
      "Supply private administrator and service settings in the provisioning process.",
    );
  const db = createClient(target.env.VITE_SUPABASE_URL, key, {
    auth: { persistSession: false },
  });
  const { count, error } = await db
    .from("organizations")
    .select("id", { count: "exact", head: true });
  if (error || count !== 0)
    throw Error("A verified empty project is required.");
  await createAccount(db, {
    org: crypto.randomUUID(),
    organization_name: brand.name,
    display_name: "Workspace administrator",
    username,
    password,
    role: "super",
  });
  console.log("Created initial administrator.");
  process.exit(0);
}

const parent = resolve(".uems-releases", id);
await mkdir(parent, { recursive: true });
const dir = await mkdtemp(join(parent, preview ? "preview-" : "release-"));
const web = join(dir, "dist");
const android = join(dir, "android-widget");
const assets = join(dir, "public");
await mkdir(assets);
const put = (file, value) =>
  writeFile(
    file,
    typeof value === "string" || Buffer.isBuffer(value)
      ? value
      : JSON.stringify(value, null, 2),
  );
const browser = await chromium.launch();
const crest = brand.crest ? await readFile("deployments/" + id + ".png") : null;
try {
  const page = await browser.newPage();
  for (const size of [192, 512]) {
    await page.setViewportSize({ width: size, height: size });
    if (crest) {
      await page.setContent('<body style="margin:0;background:#f3faff;display:grid;place-items:center;height:100vh"><img style="width:80%;height:80%;object-fit:contain" src="data:image/png;base64,' + crest.toString("base64") + '">');
      await page.locator("img").evaluate(img => img.decode());
    } else await page.setContent(
      '<style>body{margin:0}</style><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path fill="' +
        brand.color +
        '" d="M0 0H100V100H0Z"/><g fill="none" stroke="white" stroke-width="5" stroke-linecap="round"><rect x="23" y="26" width="54" height="51" rx="7"/><path d="M24 41H76M36 20V31M64 20V31M37 58L47 67L64 50"/></g></svg>',
    );
    await page.screenshot({ path: join(assets, "icon-" + size + ".png") });
  }
} finally {
  await browser.close();
}
if (crest) await put(join(assets,"logo.png"),crest);
else await copyFile(join(assets, "icon-512.png"), join(assets, "logo.png"));
for (const name of ["theme.js", "offline.js", "offline.html", "sw.js"]) {
  const body = (await read("public/" + name)).replaceAll("#174e3b",brand.color).replaceAll("#f6f8f5","#f2f8fe").replaceAll(
    "11 Inf Div HQ",
    brand.name,
  );
  await put(join(assets, name), body);
}
await put(join(assets, "manifest.webmanifest"), {
  ...(await json("public/manifest.webmanifest")),
  name: brand.name,
  short_name: brand.shortName,
  theme_color: brand.color,
  background_color: "#f2f8fe",
});
const origins = preview
  ? ["https://" + id + ".invalid"]
  : [
      "https://" + project + ".web.app",
      "https://" + project + ".firebaseapp.com",
    ];
const backend = target?.env.VITE_SUPABASE_URL || "https://unconfigured.invalid";
// Copy only build inputs. Local Firebase settings and signing material stay outside.
for (const path of [
  "gradlew",
  "gradlew.bat",
  "gradle.properties",
  "build.gradle.kts",
  "settings.gradle.kts",
  "app/build.gradle.kts",
  "gradle/wrapper/gradle-wrapper.jar",
  "gradle/wrapper/gradle-wrapper.properties",
  ...(await readdir("android-widget/app/src", { recursive: true })).map((p) =>
    join("app/src", p),
  ),
]) {
  const name = path.replaceAll("\\", "/");
  if (
    (name.startsWith("app/src/") && !/\.(kt|xml)$/.test(name)) ||
    name.endsWith("/firebase.xml") ||
    name.endsWith("/Deployment.kt")
  )
    continue;
  await mkdir(dirname(join(android, path)), { recursive: true });
  await copyFile(join("android-widget", path), join(android, path));
}
const main = join(android, "app/src/main");
await mkdir(join(main, "res/drawable-nodpi"), { recursive: true });
await put(
  join(main, "java/org/uems/agenda/Deployment.kt"),
  "package org.uems.agenda\ninternal val hostedOrigins = setOf(" +
    origins.map((x) => JSON.stringify(x)).join(",") +
    ")\n" +
    "internal const val hostedBackend = " +
    JSON.stringify(backend) +
    "\ninternal const val restrictWorkspace = true\n",
);
await appendFile(
  join(android, "gradle.properties"),
  "\nuemsPackage=" + brand.androidPackage + "\n",
);
await copyFile(
  join(assets, "logo.png"),
  join(main, "res/drawable-nodpi/uems_icon.png"),
);
const strings = join(main, "res/values/strings.xml");
await put(
  strings,
  (await read(strings)).replaceAll("11 Inf Div HQ", brand.shortName),
);
if (target)
  await put(
    join(main, "res/values/firebase.xml"),
    androidConfig(
      await json(join(privateDir, "google-services.json")),
      project,
      brand.androidPackage,
    ),
  );

const env = target?.env || {
  VITE_SUPABASE_URL: "",
  VITE_SUPABASE_ANON_KEY: "",
  VITE_VAPID_PUBLIC_KEY: "",
  VITE_HOSTED_API_ENABLED: "",
};
process.env.NODE_ENV = "production";
const { build } = await import("vite");
await build({
  envDir: false,
  publicDir: assets,
  define: {
    ...Object.fromEntries(
      Object.entries(env).map(([k, v]) => [
        "import.meta.env." + k,
        JSON.stringify(v),
      ]),
    ),
  },
  resolve: {
    alias: [
      {
        find: /^\.\/brief-art\/(cover\.jpeg|left\.png|right\.png)$/,
        replacement: join(assets, "logo.png").replaceAll("\\", "/"),
      },
    ],
  },
  plugins: [
    {
      name: "uems-org",
      enforce: "pre",
      load(file) {
        if (file.endsWith("/src/brand.ts"))
          return (
            "export const brand=" +
            JSON.stringify({ ...brand, standalone: true, preview })
          );
      },
      transformIndexHtml(html) {
        return html
          .replace("<html",'<html data-standalone="true"')
          .replaceAll("11 Inf Div HQ", brand.name)
          .replaceAll("#174e3b", brand.color);
      },
    },
  ],
  build: { outDir: web, emptyOutDir: false },
});
if (target) {
  await put(join(web, "uems-gateway.json"), { anon: target.anonKey });
  await put(
    join(dir, "hosted-jobs.sql"),
    (await read("deployments/hosted-jobs.sql"))
      .replaceAll("__BACKEND__", backend)
      .replaceAll("__ORG__", brand.name),
  );
}
for (const file of await readdir(web, { recursive: true })) {
  if (!/\.(html|js|webmanifest|json)$/.test(file)) continue;
  const contents = await read(join(web, file));
  if (
    /11 Inf Div HQ|mkfihroejvfigzahtqtj|uems-production-3d598|sxhyrvkfvqrqvemaomaw|uems-calendar-pilot-3d598/.test(
      contents,
    )
  )
    throw Error("Previous organization reference in " + file);
}
console.log("Prepared", dir);
if (action === "deploy") {
  const health = await fetch(backend + "/functions/v1/api/health", {
    headers: { Authorization: "Bearer " + target.anonKey, Origin: origins[0] },
  });
  if (
    !health.ok ||
    health.headers.get("access-control-allow-origin") !== origins[0]
  )
    throw Error("Check deployed API and allowed origins.");
  const config = await json("firebase.json");
  await put(join(dir, "firebase.json"), {
    hosting: { ...config.hosting, site: project, public: "dist" },
  });
  execFileSync(
    process.platform === "win32" ? "firebase.cmd" : "firebase",
    ["deploy", "--only", "hosting", "--project", project, "--non-interactive"],
    { cwd: dir, stdio: "inherit", shell: process.platform === "win32" },
  );
}
