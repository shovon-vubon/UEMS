import { useEffect, useState } from "react";
import { DateTime } from "luxon";
import {
  db,
  rows,
  stamp,
  csvCell,
  taskStatus,
  admin,
  type Workspace,
  type Task,
} from "./data";
const reports = [
  "Daily event schedule",
  "Weekly event schedule",
  "Monthly event summary",
  "Branch schedule",
  "Upcoming important events",
  "Assigned tasks",
  "Overdue tasks",
  "Notification acknowledgements",
];
export default function Report({ w }: { w: Workspace }) {
  const zone = w.org.timezone,
    now = DateTime.now().setZone(zone);
  const [report, setReport] = useState(reports[2]),
    [from, setFrom] = useState(now.startOf("month").toISODate()!),
    [to, setTo] = useState(now.endOf("month").toISODate()!),
    [branch, setBranch] = useState(""),
    [table, setTable] = useState<string[][]>([]),
    [error, err] = useState(""),
    [busy, wait] = useState(true);
  const task = report.includes("tasks"),
    notice = report === reports[7],
    headers = task
      ? ["Task", "Due", "Status"]
      : notice
        ? ["Recipient", "Notification", "Status", "Attempts", "Acknowledged"]
        : ["Event", "Start", "Status"];
  useEffect(() => {
    let valid = true;
    async function fetchRows() {
      const start = DateTime.fromISO(from, { zone })
          .startOf("day")
          .toUTC()
          .toISO(),
        end = DateTime.fromISO(to, { zone })
          .plus({ days: 1 })
          .startOf("day")
          .toUTC()
          .toISO();
      if (!start || !end || start >= end)
        throw Error("Select a valid date range.");
      const result: string[][] = [];
      for (let offset = 0; ; offset += 250) {
        const dateKey = task || notice ? "due" : "starts";
        let q = db
          .from(notice ? "notifications" : task ? "tasks" : "events")
          .select("*");
        q =
          task || notice
            ? q.gte(dateKey, start).lt(dateKey, end)
            : q.gt("ends", start).lt("starts", end);
        if (!task && !notice) q = q.eq("archived", false);
        if (branch && !notice) q = q.eq("branch", branch);
        if (report === reports[4])
          q = q
            .neq("status", "Cancelled")
            .in("priority", ["Important", "Urgent"])
            .gte("starts", new Date().toISOString());
        const items = await rows(
          q
            .order(dateKey)
            .order("id")
            .range(offset, offset + 249),
        );
        if (!valid) return;
        for (const item of items) {
          if (task) {
            const status = taskStatus(item as Task);
            if (report !== reports[6] || status === "Overdue")
              result.push([item.title, stamp(item.due, zone), status]);
          } else if (notice) {
            result.push([
              w.people.find((p) => p.id === item.person)?.display_name || "",
              item.kind,
              item.state,
              String(item.attempts),
              item.acknowledged_at ? "Acknowledged" : "Pending",
            ]);
          } else
            result.push([item.title, stamp(item.starts, zone), item.status]);
        }
        if (items.length < 250) break;
      }
      if (valid) {
        setTable(result);
        wait(false);
      }
    }
    wait(true);
    err("");
    setTable([]);
    void fetchRows().catch((e) => {
      if (valid) {
        err(e.message);
        wait(false);
      }
    });
    return () => {
      valid = false;
    };
  }, [report, from, to, branch, zone, w, task, notice]);
  async function exportCsv() {
    try {
      await rows(db.rpc("log_export"));
      const url = URL.createObjectURL(
        new Blob(
          [
            [headers, ...table]
              .map((r) => r.map(csvCell).join(","))
              .join("\r\n"),
          ],
          { type: "text/csv" },
        ),
      );
      const a = document.createElement("a");
      a.href = url;
      a.download = "uems-report.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      err((e as Error).message);
    }
  }
  return (
    <>
      <div className="filters">
        <select
          aria-label="Report"
          value={report}
          onChange={(e) => {
            const r = e.target.value;
            setReport(r);
            if (reports.indexOf(r) < 3) {
              const unit = (["day", "week", "month"] as const)[
                reports.indexOf(r)
              ];
              setFrom(now.startOf(unit).toISODate()!);
              setTo(now.endOf(unit).toISODate()!);
            }
          }}
        >
          {reports.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <input
          aria-label="From"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <input
          aria-label="Through"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
        {!notice && (
          <select
            aria-label="Report branch"
            value={branch}
            onChange={(e) => setBranch(e.target.value)}
          >
            <option value="">All branches</option>
            {w.branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <button disabled={busy} onClick={() => window.print()}>
          Print / PDF
        </button>
        {(admin(w.me) || w.me.permissions.includes("report.export")) && (
          <button disabled={busy} onClick={() => void exportCsv()}>
            Export CSV
          </button>
        )}
      </div>
      <h2>{report}</h2>
      <small>
        {w.org.name} · {from} – {to} · Generated {stamp(now.toISO()!, zone)}
      </small>
      {error && <p role="alert">{error}</p>}
      {busy ? (
        <p>Loading report…</p>
      ) : (
        <div className="report-table">
          <table>
            <thead>
              <tr>
                {headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
