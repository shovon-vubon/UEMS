import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

test("live role boundaries and per-recipient reminder reconciliation", async ({
  request,
}, info) => {
  test.skip(info.project.name !== "desktop", "One shared local API.");
  async function signIn(username: string, password: string) {
    const r = await request.post("/api/login", {
      data: { username, password },
    });
    expect(r.status()).toBe(200);
    const db = createClient(
      process.env.VITE_SUPABASE_URL!,
      process.env.VITE_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const session = await db.auth.setSession(await r.json());
    expect(session.error).toBeNull();
    return { db, id: session.data.user!.id };
  }
  const admin = await signIn(
    process.env.ADMIN_USERNAME!,
    process.env.ADMIN_PASSWORD!,
  );
  const editor = await signIn("editor.1", process.env.DEMO_PASSWORD!);
  const member = await signIn("member.3", process.env.DEMO_PASSWORD!);
  const viewer = await signIn("viewer.4", process.env.DEMO_PASSWORD!);
  try {
    expect((await viewer.db.rpc("staff_brief_commitments", {
      anchor_date: "2098-01-01", period_kind: "day",
    })).error?.code).toBe("42501");
    const { data: membership, error } = await editor.db
      .from("memberships")
      .select("org,branch")
      .eq("person", editor.id)
      .limit(1)
      .single();
    expect(error).toBeNull();
    const start = Date.now() + 86400000,
      end = start + 3600000;
    const created = await editor.db
      .from("events")
      .insert({
        ...membership,
        title: "Review fixture",
        starts: new Date(start).toISOString(),
        ends: new Date(end).toISOString(),
        visibility: "Selected users",
        audience: [member.id],
        reminders: [15, 60],
      })
      .select("id,version")
      .single();
    expect(created.error).toBeNull();
    const id = created.data!.id;
    const read = (client: typeof editor) =>
      client.db.from("events").select("id").eq("id", id);
    expect((await read(admin)).data).toHaveLength(1);
    expect((await read(member)).data).toHaveLength(1);
    expect((await read(viewer)).data).toEqual([]);
    const denied = await viewer.db.rpc("edit_event", {
      item: id,
      expected_version: 1,
      patch: { title: "Review fixture" },
    });
    expect(denied.error).toBeTruthy();
    async function pending() {
      const result = await admin.db
        .from("notifications")
        .select("id,person,kind,due,state")
        .eq("event_id", id)
        .eq("kind", "Normal event reminder")
        .order("due");
      expect(result.error).toBeNull();
      return result.data!;
    }
    const original = await pending();
    expect(original.length).toBeGreaterThan(0);
    expect(original.some((n) => n.person === viewer.id)).toBe(false);
    async function edit(version: number, patch: Record<string, unknown>) {
      const r = await editor.db.rpc("edit_event", {
        item: id,
        expected_version: version,
        patch,
      });
      expect(r.error).toBeNull();
    }
    await edit(1, { description: "Reviewed" });
    expect((await pending()).map((n) => n.id).sort()).toEqual(
      original.map((n) => n.id).sort(),
    );
    const revised = start + 7200000;
    await edit(2, {
      starts: new Date(revised).toISOString(),
      ends: new Date(end + 7200000).toISOString(),
    });
    const moved = await pending();
    expect(moved).toHaveLength(original.length);
    expect(moved.every((n) => !original.some((old) => old.id === n.id))).toBe(
      true,
    );
    for (const person of new Set(original.map((n) => n.person))) {
      expect(
        moved.filter((n) => n.person === person).map((n) => Date.parse(n.due)),
      ).toEqual([revised - 3600000, revised - 900000]);
    }
    await edit(3, { status: "Cancelled" });
    expect(await pending()).toEqual([]);
    const cancellation = await admin.db
      .from("notifications")
      .select("person")
      .eq("event_id", id)
      .eq("kind", "Event cancelled");
    expect(cancellation.error).toBeNull();
    expect(cancellation.data?.map((n) => n.person).sort()).toEqual(
      [...new Set(original.map((n) => n.person))].sort(),
    );
  } finally {
    await Promise.all(
      [admin, editor, member, viewer].map((c) => c.db.auth.signOut()),
    );
  }
});
