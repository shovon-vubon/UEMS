import { useState } from "react";
import { db, rows, stamp } from "./data";
export default function Sessions({ zone }: { zone: string }) {
  const [sessions, set] = useState<
      { id: string; created: string; current_device: boolean }[] | null
    >(null),
    [error, err] = useState("");
  async function load() {
    try {
      set(await rows(db.rpc("my_sessions")));
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <article>
      <div>
        <strong>Signed-in devices</strong>
        <small>Review sessions and revoke access on another device.</small>
        {error && <p role="alert">{error}</p>}
        {sessions?.map((s) => (
          <p key={s.id}>
            {stamp(s.created, zone)} ·{" "}
            {s.current_device ? (
              "This device"
            ) : (
              <button
                onClick={async () => {
                  try {
                    await rows(db.rpc("revoke_session", { target: s.id }));
                    await load();
                  } catch (e) {
                    err((e as Error).message);
                  }
                }}
              >
                Revoke session
              </button>
            )}
          </p>
        ))}
      </div>
      <button onClick={() => void load()}>Review sessions</button>
    </article>
  );
}
