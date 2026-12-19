import { useState } from "react";
import { Field } from "../common";
export default function RecurrenceFields() {
  const [frequency, set] = useState("");
  return (
    <>
      <Field name="Repeat">
        <select
          name="repeat"
          value={frequency}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">Does not repeat</option>
          {["Daily", "Weekly", "Monthly", "Yearly"].map((f) => (
            <option key={f}>{f}</option>
          ))}
        </select>
      </Field>
      {frequency && (
        <>
          <Field name="Repeat interval">
            <input
              name="interval"
              type="number"
              min="1"
              max="52"
              required
              defaultValue="1"
            />
          </Field>
          {frequency === "Weekly" && (
            <fieldset>
              <legend>Weekdays (defaults to start day)</legend>
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                (day, i) => (
                  <label key={day}>
                    <input type="checkbox" name="weekday" value={i + 1} />
                    {day}
                  </label>
                ),
              )}
            </fieldset>
          )}
          <Field name="Maximum occurrences">
            <input
              name="count"
              type="number"
              min="1"
              max="104"
              required
              defaultValue="4"
            />
          </Field>
          <Field name="Repeat through">
            <input name="until" type="date" />
          </Field>
        </>
      )}
    </>
  );
}
