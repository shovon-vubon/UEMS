import { useEffect, useState } from "react";
import { db, rows } from "./data";
export default function Dashboard({ revision }: { revision: unknown }) {
  const [counts, set] = useState<Record<string, number>>({}),
    [error, err] = useState("");
  useEffect(() => {
    let active = true;
    void rows(db.rpc("dashboard_counts"))
      .then((data) => {
        if (active) {
          set(data);
          err("");
        }
      })
      .catch((e) => {
        if (active) err(e.message);
      });
    return () => {
      active = false;
    };
  }, [revision]);
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <div className="metrics">
        {Object.entries(counts).map(([label, n]) => (
          <article key={label}>
            <small>{label}</small>
            <strong>{n}</strong>
          </article>
        ))}
      </div>
    </>
  );
}
