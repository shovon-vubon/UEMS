// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
const source = readFileSync("public/offline.js", "utf8");
afterEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});
it("removes visible offline content when the cached session has an invalid expiry", () => {
  document.body.innerHTML =
    '<p id="synced">Yesterday</p><ul><li>Fictional title</li></ul>';
  sessionStorage.setItem("offline-user", "fixture");
  sessionStorage.setItem(
    "uems.auth",
    JSON.stringify({ user: { id: "fixture" }, expires_at: "invalid" }),
  );
  const open = vi.fn();
  vi.stubGlobal("indexedDB", { open });
  new Function(source)();
  expect(open).not.toHaveBeenCalled();
  expect(document.querySelector("ul").textContent).toBe("");
  expect(document.querySelector("#synced").textContent).toBe("");
});
