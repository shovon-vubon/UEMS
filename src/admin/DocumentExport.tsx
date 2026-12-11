import { useEffect, useState } from "react";
import { db, rows } from "../data";

type Job = { id: string; state: string; failure: string | null };

export default function DocumentExport({
  record,
  version,
  requester,
}: {
  record: string;
  version: number;
  requester: string;
}) {
  const [format, setFormat] = useState("pdf");
  const [open, setOpen] = useState(false);
  const [job, setJob] = useState<Job | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, refresh] = useState(0);
  useEffect(() => {
    if (!open) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const latest = await rows<Job | null>(
          db
            .from("document_jobs")
            .select("id,state,failure")
            .eq("requester", requester)
            .eq("record_id", record)
            .eq("revision", version)
            .eq("format", format)
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false })
            .limit(1)
            .maybeSingle(),
        );
        if (live) {
          setJob(latest);
          if (latest && ["Processing", "Queued"].includes(latest.state))
            timer = setTimeout(read, 1500);
        }
      } catch (e) {
        if (live) {
          setJob(null);
          setError((e as Error).message);
        }
      }
    }
    void read();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [record, version, requester, format, open, reload]);

  async function act(action: "request" | "cancel" | "download") {
    setBusy(true);
    setError("");
    try {
      if (action === "request") {
        await rows(
          db.rpc("request_document", {
            item: record,
            expected_version: version,
            kind: format,
          }),
        );
      } else if (job && action === "cancel") {
        await rows(db.rpc("cancel_document", { item: job.id }));
      } else if (job) {
        const data = await rows(db.rpc("download_document", { item: job.id }));
        const bytes = Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes]));
        const link = document.createElement("a");
        link.href = url;
        link.download = "report-v" + version + "." + format;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      refresh((n) => n + 1);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const pending = job?.state === "Processing" || job?.state === "Queued";
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Export document</summary>
      <label>
        File format{" "}
        <select
          disabled={busy}
          value={format}
          onChange={(e) => {
            setJob(null);
            setError("");
            setFormat(e.target.value);
          }}
        >
          {["pdf", "docx", "xlsx", "pptx"].map((kind) => (
            <option value={kind} key={kind}>
              {kind.toUpperCase()}
            </option>
          ))}
        </select>
      </label>
      {job && (
        <p role="status">
          {job.state}
          {job.failure && " — " + job.failure}
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        disabled={busy}
        onClick={() =>
          void act(
            pending
              ? "cancel"
              : job?.state === "Completed"
                ? "download"
                : "request",
          )
        }
      >
        {pending
          ? "Cancel export"
          : job?.state === "Completed"
            ? "Download file"
            : "Generate file"}
      </button>
    </details>
  );
}
