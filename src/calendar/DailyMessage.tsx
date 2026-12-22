import type { Org } from "../data";
import { formatEvent, formatMessage } from "./messageFormat";
import { useEffect, useRef, useState } from "react";
import { DateTime } from "luxon";
import { Field, Modal } from "../common";
import { db, rows } from "../data";

export default function DailyMessage({
  day,
  zone,
  org,
  close,
}: {
  day: string;
  zone: string;
  org: Org;
  close: () => void;
}) {
  const [date, setDate] = useState(day);
  const [draft, setDraft] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [attempt, retry] = useState(0);
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const start = DateTime.fromISO(date, { zone, locale: "en" }).startOf("day");
    const end = start.plus({ days: 1 });
    async function load() {
      setDraft(null);
      setStatus("Loading events…");
      const lines = [];
      const pageSize = 250;
      for (let offset = 0; ; offset += pageSize) {
        const events = await rows(
          db
            .from("events")
            .select("title,starts,ends,all_day,description,status")
            .eq("org", org.id)
            .eq("archived", false)
            .lt("starts", end.toUTC().toISO()!)
            .gt("ends", start.toUTC().toISO()!)
            .order("starts")
            .order("id")
            .range(offset, offset + pageSize - 1)
            .abortSignal(controller.signal),
        );
        if (controller.signal.aborted) return;
        for (const event of events) {
          const from = DateTime.fromISO(event.starts, { zone });
          const to = DateTime.fromISO(event.ends, { zone });
          const time = event.all_day
            ? "All day"
            : DateTime.max(start, from).toFormat("HHmm") +
              "-" +
              (to >= end ? "2400" : to.toFormat("HHmm")) +
              " Hr";
          const details = event.description?.trim();
          const state = ["Cancelled", "Forecast"].includes(event.status)
            ? " [" + event.status + "]"
            : "";
          lines.push(
            formatEvent(org.daily_event_format, {
              time,
              title: event.title,
              status: state,
              details: details ? " (" + details + ")" : "",
              number: String(lines.length + 1),
            }),
          );
        }
        if (events.length < pageSize) break;
      }
      setDraft(
        formatMessage(
          org.daily_format,
          start.toFormat("dd LLL yyyy (cccc)"),
          lines,
        ),
      );
      setStatus("");
    }
    void load().catch(() => {
      if (!controller.signal.aborted)
        setStatus("Could not load events for this date.");
    });
    return () => controller.abort();
  }, [date, zone, org.id, org.daily_format, org.daily_event_format, attempt]);

  async function copy() {
    if (!draft) return;
    try {
      await navigator.clipboard.writeText(draft);
      setStatus("Message copied.");
    } catch {
      editor.current?.focus();
      editor.current?.select();
      setStatus("Use your device’s Copy command to copy the selected text.");
    }
  }

  async function share() {
    if (!draft) return;
    try {
      await navigator.share({ text: draft });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setStatus("Sharing is unavailable. Use Copy text to send the message.");
    }
  }

  return (
    <Modal title="Daily message" close={close}>
      <Field name="Report date">
        <input
          type="date"
          value={date}
          onChange={(e) => {
            if (e.target.value) setDate(e.target.value);
          }}
        />
      </Field>
      <p>
        Includes all events you can view for this day in {zone}. Review the text
        before sharing.
      </p>
      {draft !== null && (
        <label className="field">
          <span>Message text</span>
          <textarea
            ref={editor}
            rows={12}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        </label>
      )}
      <p role="status">{status}</p>
      {draft === null && status.startsWith("Could not") && (
        <button onClick={() => retry(attempt + 1)}>Retry</button>
      )}
      {draft && (
        <div className="filters">
          <button onClick={copy}>Copy text</button>
          <button
            onClick={() =>
              window.open(
                "https://wa.me/?text=" + encodeURIComponent(draft),
                "_blank",
                "noopener,noreferrer",
              )
            }
          >
            WhatsApp
          </button>
          {typeof navigator.share === "function" && (
            <button onClick={share}>Share…</button>
          )}
        </div>
      )}
    </Modal>
  );
}
