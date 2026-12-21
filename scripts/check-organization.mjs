import { chromium } from "@playwright/test";
import { preview } from "vite";
import { resolve, join } from "node:path";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { profile, slug } from "./organization-config.mjs";

const [id, version] = process.argv.slice(2);
slug.parse(id);
assert.match(version || "", /^preview-[a-zA-Z0-9]+$/);
const root = resolve(".uems-releases", id, version);
const brand = profile.parse(
  JSON.parse(await readFile("deployments/" + id + ".json", "utf8")),
);
const server = await preview({
  configFile: false,
  envDir: false,
  root,
  preview: { host: "127.0.0.1", port: 4321 },
});
const browser = await chromium.launch();
try {
  const origin = server.resolvedUrls.local[0];
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const outside = [];
  await page.route("**/*", (route) => {
    if (route.request().url().startsWith(origin)) return route.continue();
    outside.push(new URL(route.request().url()).hostname);
    return route.abort();
  });
  await page.goto(origin);
  await page.getByText(brand.name, { exact: true }).waitFor({ timeout: 15000 });
  assert.ok(await page.getByPlaceholder("Your username").isDisabled());
  assert.ok(await page.getByPlaceholder("Your password").isDisabled());
  assert.ok((await page.title()).includes(brand.name));
  const manifest = await (
    await page.request.get(origin + "manifest.webmanifest")
  ).json();
  assert.equal(manifest.short_name, brand.shortName);
  assert.equal(manifest.name, brand.name);
  assert.equal(manifest.theme_color, brand.color);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.screenshot({ path: join(root, "login.png") });
  await page.goto(origin + "offline.html");
  assert.ok((await page.title()).includes(brand.name));
  assert.deepEqual(outside, []);
  console.log(
    "Local sign-in, PWA branding, offline page and origin checks passed.",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
