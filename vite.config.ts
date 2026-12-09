import tailwind from "@tailwindcss/vite";
import { defineConfig } from "vite";
export default defineConfig({
  plugins: [tailwind()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/@supabase/")) return "supabase";
          if (id.includes("/luxon/")) return "timezone";
        },
      },
    },
  },
  server: { proxy: { "/api": "http://127.0.0.1:4174" } },
  preview: { proxy: { "/api": "http://127.0.0.1:4174" } },
});
