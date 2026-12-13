import { useState, type FormEvent } from "react";
import { DateTime } from "luxon";
import { Field } from "../common";
import { db, rows, type Workspace } from "../data";
import type { BriefPeriod } from "./staffBriefDeck";

export default function StaffBrief({ w }: { w: Workspace }) {
  const [period, setPeriod] = useState("day");
  const [date, setDate] = useState(
    DateTime.now().setZone(w.org.timezone).toISODate()!,
  );
  const [title, setTitle] = useState("Staff brief");
  const [sections, setSections] = useState<
    { id: string; heading: string; body: string }[]
  >([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function generate(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const snapshot =
        period === "custom"
          ? null
          : await rows<BriefPeriod>(
              db.rpc("staff_brief_commitments", {
                anchor_date: date,
                period_kind: period,
              }),
            );
      const { downloadBrief } = await import("./staffBriefDeck");
      await downloadBrief(title.trim(), w.org.name, snapshot, sections);
      setMessage("PowerPoint ready for download.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Could not generate the presentation.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>Generate staff briefing PowerPoint</summary>
      <form onSubmit={generate}>
        <fieldset disabled={busy}>
          <Field name="Presentation title">
            <input
              required
              maxLength={150}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
          <Field name="Commitments period">
            <select value={period} onChange={(e) => setPeriod(e.target.value)}>
              <option value="day">Day</option>
              <option value="week">Week (Monday–Sunday)</option>
              <option value="month">Month</option>
              <option value="year">Year</option>
              <option value="custom">Custom slides only</option>
            </select>
          </Field>
          {period !== "custom" && (
            <Field name="Date in reporting period">
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
          )}
          {sections.map((s, index) => (
            <fieldset key={s.id}>
              <legend>Report slide {index + 1}</legend>
              <Field name="Slide heading">
                <input
                  required
                  maxLength={150}
                  value={s.heading}
                  onChange={(e) =>
                    setSections(
                      sections.map((v) =>
                        v === s ? { ...v, heading: e.target.value } : v,
                      ),
                    )
                  }
                />
              </Field>
              <Field name="Slide text">
                <textarea
                  required
                  rows={4}
                  value={s.body}
                  onChange={(e) =>
                    setSections(
                      sections.map((v) =>
                        v === s ? { ...v, body: e.target.value } : v,
                      ),
                    )
                  }
                />
              </Field>
              <button
                type="button"
                onClick={() => setSections(sections.filter((v) => v !== s))}
              >
                Remove slide
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            onClick={() =>
              setSections([
                ...sections,
                { id: crypto.randomUUID(), heading: "", body: "" },
              ])
            }
          >
            Add report slide
          </button>
          <button
            disabled={
              !title.trim() ||
              (period === "custom" && !sections.length) ||
              sections.some((s) => !s.heading.trim() || !s.body.trim())
            }
          >
            {busy ? "Generating…" : "Download PowerPoint"}
          </button>
        </fieldset>
      </form>
      <p role="status">{message}</p>
    </details>
  );
}
