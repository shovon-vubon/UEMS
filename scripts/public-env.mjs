export function validatePublicEnv(env) {
  const allowed = [
    "VITE_HOSTED_API_ENABLED",
    "VITE_SUPABASE_URL",
    "VITE_SUPABASE_ANON_KEY",
    "VITE_VAPID_PUBLIC_KEY",
  ];
  // Vite synthesizes this entry while loading a local NODE_ENV setting.
  if (["development", "production", "test"].includes(env.VITE_USER_NODE_ENV))
    allowed.push("VITE_USER_NODE_ENV");
  if (
    Object.keys(env).some(
      (key) => key.startsWith("VITE_") && !allowed.includes(key),
    )
  )
    throw Error(
      "Unrecognized public build variable. Review the VITE_ environment.",
    );
  const key = env.VITE_SUPABASE_ANON_KEY || "";
  let role;
  if (key.split(".").length === 3) {
    try {
      role = JSON.parse(
        Buffer.from(key.split(".")[1], "base64url").toString(),
      ).role;
    } catch {
      throw Error("Invalid public Supabase key.");
    }
  }
  if (!(role === "anon" || key.startsWith("sb_publishable_")))
    throw Error("Set the public Supabase anonymous or publishable key.");
  const url = new URL(env.VITE_SUPABASE_URL);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      ))
  )
    throw Error("Set a secure Supabase origin.");
  if (!/^[\w-]{87}$/.test(env.VITE_VAPID_PUBLIC_KEY || ""))
    throw Error("Set a public VAPID key.");
}
