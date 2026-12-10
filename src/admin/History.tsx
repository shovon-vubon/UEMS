import { useEffect, useState } from "react";
import { db, rows } from "../data";

export default function History({
  domain,
  id,
  version,
  restore,
}: {
  domain: "events" | "tasks" | "admin_records";
  id: string;
  version: number;
  restore?: (v: number) => void;
}) {
  const [open, show] = useState(false);
  const [entries, setEntries] = useState<
    {
      version: number;
      observed_at: string;
      snapshot: Record<string, unknown>;
    }[]
  >([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setEntries([]);
    setError("");
    void rows(
      db
        .from(domain + "_history")
        .select("version,observed_at,snapshot")
        .eq("parent_id", id)
        .order("version", { ascending: false })
        .limit(25),
    )
      .then((data) => {
        if (active) setEntries(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [open, domain, id, version]);
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>Recent revisions</summary>
      {error && <p role="alert">{error}</p>}
      {entries.map((r) => (
        <details key={r.version}>
          <summary>
            Version {r.version} · {new Date(r.observed_at).toLocaleString()}
          </summary>
          <dl>
            {Object.entries(r.snapshot).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{String(v ?? "Unassigned")}</dd>
              </div>
            ))}
          </dl>
          {restore && r.version < version && (
            <button
              onClick={() => {
                if (
                  confirm("Restore the title and text as a new draft revision?")
                )
                  restore(r.version);
              }}
            >
              Restore this revision
            </button>
          )}
        </details>
      ))}
    </details>
  );
}
