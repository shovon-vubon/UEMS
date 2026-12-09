import { defineConfig } from "vitest/config";
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["tests/**/*.test.{tsx,ts,js}"],
    hookTimeout: 60000,
    testTimeout: 15000,
  },
});
