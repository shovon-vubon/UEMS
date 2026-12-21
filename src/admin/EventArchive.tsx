import { useEffect, useState } from "react";
import { db, rows, stamp, type EventRow, type Org } from "../data";

type Entry = Pick<
  EventRow,
  "id" | "version" | "title" | "ends" | "status" | "archived"
> & {
  eligible_at: string;
  approved: boolean;
};
const pageSize = 20;

export default function EventArchive({ org }: { org: Org }) {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [page, setPage] = useState(0);
  const [dueOnly, setDueOnly] = useState(false);
  const [revision, refresh] = useState(0);
  const [exported, setExported] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setEntries([]);
    setExported("");
    let request = db.from("event_archive").select("*").eq("org", org.id);
    if (dueOnly)
      request = request
        .lte("eligible_at", new Date().toISOString())
        .eq("approved", false);
    void rows<Entry[]>(
      request
        .order("ends")
        .order("id")
        .range(page * pageSize, (page + 1) * pageSize),
    )
      .then((result) => {
        if (active) setEntries(result);
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [org.id, org.version, page, dueOnly, revision]);

  async function act(entry: Entry, approve: boolean) {
    if (
      approve &&
      !window.confirm(
        "Have you saved and checked the export for “" +
          entry.title +
          "”? Approve permanent deletion of this occurrence, its history and notifications during the next cleanup?",
      )
    )
      return;
    setBusy(true);
    setError("");
    const args = { item: entry.id, expected_version: entry.version };
    try {
      if (approve) {
        await rows(db.rpc("approve_event_deletion", args));
        refresh((value) => value + 1);
      } else {
        const record = await rows(db.rpc("export_past_event", args));
        const file = new Blob([JSON.stringify(record, null, 2)], {
          type: "application/json",
        });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(file);
        link.download = "event-" + entry.id + "-v" + entry.version + ".json";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        setExported(entry.id + ":" + entry.version);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Event archive">
      <h2>Event archive</h2>
      <p>
        Past events stay on their original dates. After {org.event_months}{" "}
        {org.event_months === 1 ? "month" : "months"}, export the event and
        check the saved file before approving deletion. Linked tasks prevent
        deletion. Cancelled events are cleaned up separately after{" "}
        {org.cancelled_days} days.
      </p>
      <div className="toolbar">
        <label>
          <input
            type="checkbox"
            checked={dueOnly}
            disabled={busy}
            onChange={(e) => {
              setPage(0);
              setDueOnly(e.target.checked);
            }}
          />{" "}
          Due for review only
        </label>
        <button
          disabled={busy || loading}
          onClick={() => refresh((n) => n + 1)}
        >
          Refresh archive
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p>Loading archive…</p>
      ) : (
        !entries.length && !error && <p>No past events on this page.</p>
      )}
      {entries.slice(0, pageSize).map((entry) => (
        <article key={entry.id} className="archive-entry">
          <div>
            <strong>{entry.title}</strong>
            <p>
              Ended {stamp(entry.ends, org.timezone)} ·{" "}
              {entry.archived ? "Removed" : entry.status}
            </p>
            <small>
              {entry.approved
                ? "Approved for scheduled cleanup"
                : "Review from " + stamp(entry.eligible_at, org.timezone)}
            </small>
          </div>
          <div>
            <button disabled={busy} onClick={() => void act(entry, false)}>
              Export JSON
            </button>
            {!entry.approved && Date.parse(entry.eligible_at) <= Date.now() && (
              <button
                disabled={busy || exported !== entry.id + ":" + entry.version}
                onClick={() => void act(entry, true)}
              >
                Approve deletion
              </button>
            )}
          </div>
        </article>
      ))}
      {(page > 0 || entries.length > pageSize) && (
        <div className="toolbar">
          <button
            disabled={busy || loading || page === 0}
            onClick={() => setPage(page - 1)}
          >
            Previous page
          </button>
          <span>Page {page + 1}</span>
          <button
            disabled={busy || loading || entries.length <= pageSize}
            onClick={() => setPage(page + 1)}
          >
            Next page
          </button>
        </div>
      )}
    </section>
  );
}
