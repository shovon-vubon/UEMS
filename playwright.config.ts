import { defineConfig, devices } from "@playwright/test";
import { loadEnvFile } from "node:process";
loadEnvFile(".env");
if (
  process.env.NODE_ENV !== "development" ||
  !["localhost", "127.0.0.1"].includes(
    new URL(process.env.VITE_SUPABASE_URL!).hostname,
  ) ||
  (process.env.SUPABASE_INTERNAL_URL &&
    !["localhost", "127.0.0.1"].includes(
      new URL(process.env.SUPABASE_INTERNAL_URL).hostname,
    ))
)
  throw Error("Browser tests require a local development Supabase workspace.");
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 75000,
  workers: 1,
  use: { baseURL: "http://127.0.0.1:5173", trace: "off" },
  projects: [
    {
      name: "tablet",
      testMatch: /layout.spec.ts/,
      use: {
        viewport: { width: 820, height: 1180 },
        isMobile: true,
        hasTouch: true,
      },
    },
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["Pixel 7"], defaultBrowserType: "chromium" },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:5173",
    reuseExistingServer: true,
    timeout: 60000,
  },
});
