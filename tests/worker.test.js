import { it, expect, vi } from "vitest";
import { deliver } from "../scripts/delivery.mjs";
function database({
  authorized = true,
  previous = [],
  devices = [
    {
      id: "device",
      endpoint: "https://fcm.googleapis.com/test",
      auth: "a",
      p256dh: "k",
    },
  ],
} = {}) {
  const effects = [],
    db = {
      rpc: () => Promise.resolve({ data: authorized, error: null }),
      from(table) {
        let method = "",
          body;
        const q = {
          select() {
            method = "select";
            return q;
          },
          update(v) {
            method = "update";
            body = v;
            return q;
          },
          insert(v) {
            method = "insert";
            body = v;
            return q;
          },
          delete() {
            method = "delete";
            return q;
          },
          eq() {
            return q;
          },
          limit() {
            return q;
          },
          single() {
            return q;
          },
          then(resolve) {
            effects.push({ table, method, body });
            const data =
              method === "select"
                ? {
                    organizations: { active: true },
                    profiles: { push_enabled: true },
                    push_devices: devices,
                    push_attempts: previous,
                  }[table]
                : null;
            return Promise.resolve({ data, error: null }).then(resolve);
          },
        };
        return q;
      },
    };
  return { db, effects };
}
const job = { id: "notification", lease: "lease", person: "user", attempts: 1 };
it("sends only an opaque notification identifier and records acceptance", async () => {
  const { db, effects } = database(),
    send = vi.fn().mockResolvedValue({});
  await deliver(db, send, job);
  expect(JSON.parse(send.mock.calls[0][1])).toEqual({ id: job.id });
  expect(effects.at(-1).body.state).toBe("Accepted by push service");
});
it("backs off a recoverable error and eventually records failure", async () => {
  const { db, effects } = database(),
    send = vi.fn().mockRejectedValue({ statusCode: 503 });
  await deliver(db, send, job);
  expect(effects.at(-1).body.state).toBe("Queued");
  expect(Date.parse(effects.at(-1).body.available)).toBeGreaterThan(Date.now());
  await deliver(db, send, { ...job, attempts: 6 });
  expect(effects.at(-1).body.state).toBe("Failed");
});
it("removes expired devices", async () => {
  const { db, effects } = database();
  await deliver(db, vi.fn().mockRejectedValue({ statusCode: 410 }), job);
  expect(
    effects.some((e) => e.method === "delete" && e.table === "push_devices"),
  ).toBe(true);
});
it("suppresses unauthorized and already accepted deliveries", async () => {
  const send = vi.fn();
  for (const options of [{ authorized: false }, { previous: [{ id: 1 }] }])
    await deliver(database(options).db, send, job);
  expect(send).not.toHaveBeenCalled();
});
