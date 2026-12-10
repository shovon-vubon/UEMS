import { it, expect } from "vitest";
import { validatePublicEnv } from "../scripts/public-env.mjs";
const env = {
  VITE_SUPABASE_URL: "https://example.invalid",
  VITE_SUPABASE_ANON_KEY: "sb_publishable_fictional",
  VITE_VAPID_PUBLIC_KEY: "A".repeat(87),
};
it("only builds with recognized public settings", () => {
  expect(() => validatePublicEnv(env)).not.toThrow();
  expect(() => validatePublicEnv({ ...env, VITE_EXTRA: "fictional" })).toThrow(
    /Unrecognized/,
  );
  expect(() =>
    validatePublicEnv({
      ...env,
      VITE_SUPABASE_ANON_KEY: "sb_secret_fictional",
    }),
  ).toThrow(/public Supabase/);
  expect(() =>
    validatePublicEnv({ ...env, VITE_SUPABASE_URL: "http://example.invalid" }),
  ).toThrow(/secure/);
});
