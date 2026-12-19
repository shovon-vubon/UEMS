import tailwind from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
export default defineConfig(({ mode }) => {
  const publicKeys = [
    "VITE_HOSTED_API_ENABLED",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_ANON_KEY",
    "VITE_VAPID_PUBLIC_KEY",
  ];
  const env = loadEnv(mode, process.cwd(), publicKeys);
  return {
    envPrefix: [],
    define: Object.fromEntries(
      publicKeys.map((key) => [
        "import.meta.env." + key,
        JSON.stringify(env[key] || ""),
      ]),
    ),
    plugins: [tailwind()],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes("/@supabase/")) return "supabase";
            if (id.includes("/luxon/")) return "timezone";
          },
        },
      },
    },
    server: { proxy: { "/api": "http://127.0.0.1:4174" } },
    preview: { proxy: { "/api": "http://127.0.0.1:4174" } },
  };
});
