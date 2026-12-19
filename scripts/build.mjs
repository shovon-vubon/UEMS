process.env.NODE_ENV = "production";
const { build, loadEnv } = await import("vite");
const { validatePublicEnv } = await import("./public-env.mjs");
validatePublicEnv(loadEnv("production", process.cwd(), "VITE_"));
await build();
const hosted = loadEnv("production", process.cwd(), "VITE_");
if (hosted.VITE_HOSTED_API_ENABLED === "1") {
  const { writeFile } = await import("node:fs/promises");
  await writeFile("dist/uems-gateway.json", JSON.stringify({anon:hosted.VITE_SUPABASE_ANON_KEY}));
}
