import { useState } from "react";
import { db, rows } from "./data";
export default function WidgetPair() {
  const [token, set] = useState(""),
    [message, msg] = useState("");
  return (
    <article>
      <div>
        <strong>Android calendar widget</strong>
        <small>
          Pair the companion on a personal device. The read-only code expires in
          seven days. Pairing again replaces the previous code.
        </small>
        {token && (
          <p>
            <code style={{ overflowWrap: "anywhere" }}>{token}</code>
          </p>
        )}
        {message && <small>{message}</small>}
      </div>
      <button
        onClick={async () => {
          try {
            set(await rows(db.rpc("pair_widget")));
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
            msg("Widget access revoked.");
          } catch {
            msg("Revocation failed.");
          }
        }}
      >
        Revoke widget
      </button>
    </article>
  );
}
