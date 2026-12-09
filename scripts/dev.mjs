import { spawn } from "node:child_process";
const children = [
  ["--env-file-if-exists=.env", "scripts/api.mjs"],
  ["--env-file-if-exists=.env", "scripts/worker.mjs"],
  [
    "node_modules/vite/bin/vite.js",
    "--host",
    "127.0.0.1",
    ...process.argv.slice(2),
  ],
].map((args) => spawn(process.execPath, args, { stdio: "inherit" }));
let stopped = false;
function stop(code) {
  if (stopped) return;
  stopped = true;
  for (const child of children) child.kill();
  process.exitCode = code;
}
for (const child of children) child.on("exit", (code) => stop(code || 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
