import { useEffect, useState } from "react";
import { Field } from "../common";
import { db, rows, type EventRow } from "../data";

type State = { publication: string; scheduling: string; completion: string };
const choices = {
  publication: ["Draft", "Published"],
  scheduling: [
    "Unspecified",
    "Tentative",
    "Confirmed",
    "Postponed",
    "Cancelled",
  ],
  completion: [
    "Unspecified",
    "Not started",
    "In progress",
    "Completed",
    "Not completed",
  ],
};
export default function Lifecycle({
  event,
  editable,
  refresh,
}: {
  event: EventRow;
  editable: boolean;
  refresh: () => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [baseline, edit] = useState<{ state: State; version: number } | null>(
    null,
  );
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let active = true;
    void rows<State>(
      db
        .from("event_lifecycle")
        .select("publication,scheduling,completion")
        .eq("event_id", event.id)
        .single(),
    )
      .then((value) => {
        if (active) setState(value);
      })
      .catch((e) => {
        if (active) fail(e.message);
      });
    return () => {
      active = false;
    };
  }, [event.id, event.version]);
  return (
    <details>
      <summary>Event lifecycle</summary>
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <p>
            {state.publication} · {state.scheduling} · {state.completion}
          </p>
          {editable && !baseline && (
            <button onClick={() => edit({ state, version: event.version })}>
              Change lifecycle
            </button>
          )}
          {baseline && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                if (
                  f.get("scheduling") === "Cancelled" &&
                  baseline.state.scheduling !== "Cancelled" &&
                  !confirm("Cancel this event?")
                )
                  return;
                wait(true);
                fail("");
                try {
                  await rows(
                    db.rpc("change_lifecycle", {
                      item: event.id,
                      expected_version: baseline.version,
                      pub: f.get("publication"),
                      sched: f.get("scheduling"),
                      done: f.get("completion"),
                    }),
                  );
                  edit(null);
                  refresh();
                } catch (x) {
                  fail((x as Error).message);
                } finally {
                  wait(false);
                }
              }}
            >
              {(Object.keys(choices) as (keyof State)[]).map((k) => (
                <Field key={k} name={k}>
                  <select name={k} defaultValue={baseline.state[k]}>
                    {choices[k].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </Field>
              ))}
              <button disabled={busy}>Save lifecycle</button>
              <button type="button" onClick={() => edit(null)}>
                Cancel edit
              </button>
            </form>
          )}
        </>
      )}
    </details>
  );
}
