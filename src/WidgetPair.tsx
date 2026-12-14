import { useState } from "react";
import { db, rows } from "./data";
export default function WidgetPair() {
  const [token, set] = useState(""),
    [message, msg] = useState("");
  const [busy, setBusy] = useState(false);
  const [handoff, setHandoff] = useState("");
  const android = /Android/i.test(navigator.userAgent);
  async function addWidget() {
    setBusy(true);
    msg("");
    setHandoff("");
    set("");
    try {
      const ticket = await rows<string>(db.rpc("begin_widget_setup"));
      const link =
        "intent://setup#Intent;scheme=uems-widget;package=org.uems.agenda;S.origin=" +
        encodeURIComponent(location.origin) +
        ";S.ticket=" +
        encodeURIComponent(ticket) +
        ";end";
      setHandoff(link);
      location.assign(link);
    } catch {
      msg("Widget setup could not start. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <article>
      <div>
        <strong>Android calendar widget</strong>
        <small>
          {android
            ? "Open the installed Android companion to place your agenda."
            : "Open Settings on your Android phone to add your agenda to its home screen."}
        </small>
        {android && (
          <button className="primary" disabled={busy} onClick={addWidget}>
            Add to home screen
          </button>
        )}
        {handoff && (
          <small>
            If the companion did not open, <a href={handoff}>open it here</a>.
          </small>
        )}
        {message && <small role="status">{message}</small>}
        <details>
          <summary>Manage widget access</summary>
          {token && (
            <p>
              <code style={{ overflowWrap: "anywhere" }}>{token}</code>
            </p>
          )}
          <button
            onClick={async () => {
              try {
                set(await rows(db.rpc("pair_widget")));
                setHandoff("");
                msg("");
              } catch {
                msg("Pairing failed.");
              }
            }}
          >
            Generate pairing code
          </button>
          <button
            onClick={async () => {
              try {
                await rows(db.rpc("revoke_widget"));
                set("");
                setHandoff("");
                msg("Widget access revoked.");
              } catch {
                msg("Revocation failed.");
              }
            }}
          >
            Revoke widget
          </button>
        </details>
      </div>
    </article>
  );
}
