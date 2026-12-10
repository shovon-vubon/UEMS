import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
export function service() {
  return createClient(
    process.env.SUPABASE_INTERNAL_URL || process.env.VITE_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function value(query) {
  const { data, error } = await query;
  if (error) throw Error("The database could not complete this operation.");
  return data;
}
export async function createAccount(
  db,
  {
    username,
    password,
    display_name,
    org,
    role,
    permissions = [],
    branches = [],
    actor = null,
    organization_name = null,
  },
) {
  if (
    typeof username !== "string" || !/^[a-z0-9_.-]{3,48}$/.test(username) ||
    typeof password !== "string" ||
    password.length < 12 ||
    password.length > 128 ||
    typeof display_name !== "string" || !display_name.trim() || display_name.trim().length > 160 ||
    !Array.isArray(permissions) || permissions.length > 32 ||
    !Array.isArray(branches) || branches.length > 256
  )
    throw Error(
      "Enter a valid username, name and password of 12–128 characters.",
    );
  const { data, error } = await db.auth.admin.createUser({
    email: randomUUID() + "@accounts.invalid",
    password,
    email_confirm: true,
  });
  if (error) throw Error("Account creation failed.");
  try {
    await value(
      db.rpc("provision_account", {
        actor,
        organization_name,
        person: data.user.id,
        organization: org,
        login_name: username,
        full_name: display_name,
        account_role: role,
        rights: permissions,
        branch_ids: branches,
      }),
    );
  } catch (e) {
    await db.auth.admin.deleteUser(data.user.id);
    throw e;
  }
  return data.user.id;
}
