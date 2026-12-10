process.env.NODE_ENV = "production";
const { build, loadEnv } = await import("vite");
const { validatePublicEnv } = await import("./public-env.mjs");
validatePublicEnv(loadEnv("production", process.cwd(), "VITE_"));
await build();
