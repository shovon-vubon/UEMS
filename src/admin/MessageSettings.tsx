import { useState } from "react";
import type { Org } from "../data";
import {
  defaultMessage,
  defaultEvent,
  formatMessage,
  formatEvent,
} from "../calendar/messageFormat";

export default function MessageSettings({ org }: { org: Org }) {
  const [message, setMessage] = useState(org.daily_format ?? defaultMessage);
  const [line, setLine] = useState(org.daily_event_format ?? defaultEvent);
  const sample = formatEvent(line, {
    time: "0900-1000 Hr",
    title: "Team meeting",
    status: " [Forecast]",
    details: " (Conference room)",
    number: "1",
  });
  return (
    <details>
      <summary>Daily message format</summary>
      <p>
        Changes apply to new drafts for this organization. Keep {"{events}"}{" "}
        once for the event list. Use {"{date}"} for the selected date.
      </p>
      <label className="field">
        <span>Message format</span>
        <textarea
          name="daily_format"
          rows={10}
          required
          maxLength={4000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <label className="field">
        <span>Event line format</span>
        <textarea
          name="daily_event_format"
          rows={2}
          required
          maxLength={500}
          value={line}
          onChange={(e) => setLine(e.target.value)}
        />
      </label>
      <p>
        Keep {"{title}"} for the event name. Add {"{number}"} for numbering,{" "}
        {"{time}"} for hours, {"{status}"} for cancelled or forecast labels and{" "}
        {"{details}"} for descriptions in parentheses.
      </p>
      <strong>Sample preview</strong>
      <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
        {formatMessage(message, "10 Feb 2099 (Tuesday)", [sample])}
      </p>
      <button
        type="button"
        onClick={() => {
          setMessage(defaultMessage);
          setLine(defaultEvent);
        }}
      >
        Restore default format
      </button>
    </details>
  );
}
