export async function result(query) {
  const { data, error } = await query;
  if (error) throw Error("Database operation failed");
  return data;
}
export async function deliver(db, send, job) {
  const allowed = () =>
    result(db.rpc("dispatch_allowed", { item: job.id, token: job.lease }));
  const finish = (state, extra = {}) =>
    result(
      db
        .from("notifications")
        .update({ state, lease: null, ...extra })
        .eq("id", job.id)
        .eq("lease", job.lease),
    );
  if (!(await allowed())) return finish("Superseded");
  const org = await result(
    db.from("organizations").select("active").eq("id", job.org).single(),
  );
  if (!org.active) return finish("Superseded");
  const pref = await result(
    db.from("profiles").select("push_enabled").eq("id", job.person).single(),
  );
  if (!pref.push_enabled) return finish("In-app only");
  const devices = await result(
    db.from("push_devices").select("*").eq("person", job.person),
  );
  let temporary = false,
    accepted = false;
  for (const device of devices) {
    if (!(await allowed())) return finish("Superseded");
    const previous = await result(
      db
        .from("push_attempts")
        .select("id")
        .eq("notification", job.id)
        .eq("device", device.id)
        .eq("result", "Accepted")
        .limit(1),
    );
    if (previous.length) {
      accepted = true;
      continue;
    }
    let status = "Accepted";
    try {
      await send(
        {
          endpoint: device.endpoint,
          keys: { auth: device.auth, p256dh: device.p256dh },
        },
        JSON.stringify({ id: job.id }),
        { TTL: 600, timeout: 8000 },
      );
      accepted = true;
    } catch (e) {
      status = "Failed";
      if ([404, 410].includes(e.statusCode))
        await result(db.from("push_devices").delete().eq("id", device.id));
      else temporary = true;
    }
    await result(
      db
        .from("push_attempts")
        .insert({ notification: job.id, device: device.id, result: status }),
    );
  }
  if (temporary && job.attempts < 6)
    return finish("Queued", {
      available: new Date(Date.now() + 30000 * 2 ** job.attempts).toISOString(),
    });
  await finish(
    temporary
      ? "Failed"
      : accepted
        ? "Accepted by push service"
        : devices.length
          ? "Failed"
          : "In-app only",
  );
}
