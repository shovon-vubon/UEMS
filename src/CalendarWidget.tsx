import { useState } from "react";
import { db, rows } from "./data";
import { brand } from "./brand";

const installer = "uems-widget-2.2.apk";

export default function CalendarWidget() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  if (!/Android/i.test(navigator.userAgent)) return null;

  async function addWidget() {
    setBusy(true);
    setMessage("");
    setLink("");
    try {
      const ticket = await rows<string>(db.rpc("begin_widget_setup"));
      const intent =
        "intent://setup#Intent;scheme=uems-widget;package=" + brand.androidPackage + ";S.origin=" +
        encodeURIComponent(location.origin) +
        ";S.ticket=" +
        encodeURIComponent(ticket) +
        ";end";
      setLink(intent);
      location.assign(intent);
    } catch {
      setMessage("Could not start widget setup. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    setLink("");
    try {
      const { data, error } = await db.storage
        .from("uems-widget-pilot")
        .createSignedUrl(installer, 120, { download: installer });
      if (error || !data) throw Error();
      setMessage(
        "Open the downloaded installer, then return here and tap Add calendar widget.",
      );
      location.assign(data.signedUrl);
    } catch {
      setMessage(
        "Could not download the companion. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <article>
      <div>
        <strong>Home screen calendar widget</strong>
        <small>
          See today and tomorrow on your Android home screen. Touch and hold the
          widget, then drag its edges to resize it.
        </small>
        {import.meta.env.VITE_HOSTED_API_ENABLED === "1" && (
          <button disabled={busy} onClick={download}>
            Download widget companion
          </button>
        )}
        {link && (
          <small>
            If the companion is installed, <a href={link}>open it now</a> and
            confirm placement. If setup has expired, tap Add calendar widget
            again.
          </small>
        )}
        {message && <small role="status">{message}</small>}
      </div>
      <button className="primary" disabled={busy} onClick={addWidget}>
        Add calendar widget
      </button>
    </article>
  );
}
