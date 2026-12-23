import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Pin, Trash2 } from "lucide-react";
import { AddButton, Modal } from "./common";
import { db } from "./data";
import "./notes.css";

const blank = { title: "", body: "", pinned: false, note_day: "" };
type Note = typeof blank & {
  id?: string;
  version?: number;
  updated_at?: string;
};

export function Notes({ user }: { user: string }) {
  const [search, filter] = useState("");
  const [draft, edit] = useState<Note | null>(null);
  const [busy, saving] = useState(false);
  const [error, fail] = useState("");
  const notes = useQuery({
    queryKey: ["personal-notes", user],
    queryFn: async () => {
      const rows: Note[] = [];
      for (;;) {
        const { data, error } = await db
          .from("personal_notes")
          .select("id,title,body,pinned,note_day,updated_at,version")
          .order("pinned", { ascending: false })
          .order("updated_at", { ascending: false })
          .order("id")
          .range(rows.length, rows.length + 499);
        if (error) throw error;
        rows.push(...data);
        if (data.length < 500) return rows;
      }
    },
  });
  const visible = notes.data?.filter((n) =>
    [n.title, n.body]
      .join(" ")
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  );
  function open(note: Note) {
    fail("");
    edit({ ...note, note_day: note.note_day || "" });
  }
  async function save(discard = false) {
    if (
      !draft ||
      busy ||
      (discard && !confirm("Permanently delete this note?"))
    )
      return;
    saving(true);
    try {
      const { error } = await db.rpc("save_personal_note", {
        item: draft.id ?? null,
        expected: draft.version ?? null,
        heading: draft.title.trim(),
        content: draft.body,
        on_day: draft.note_day || null,
        is_pinned: draft.pinned,
        discard,
      });
      if (error) {
        if (error.code === "P0002") {
          fail(
            "This note changed or was deleted. Copy your edits before reopening it.",
          );
          void notes.refetch();
          return;
        }
        throw error;
      }
      edit(null);
      filter("");
      await notes.refetch();
    } catch {
      fail("Could not save changes. Check your connection and try again.");
    } finally {
      saving(false);
    }
  }
  return (
    <section className="notes">
      <div className="note-tools">
        <input
          type="search"
          aria-label="Search notes"
          placeholder="Search notes"
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <AddButton label="Add note" disabled={busy} onClick={() => open(blank)} />
      {notes.isError ? (
        <p role="alert">
          Could not load notes.{" "}
          <button onClick={() => void notes.refetch()}>Retry</button>
        </p>
      ) : !visible ? (
        <p>Loading notes...</p>
      ) : !visible.length ? (
        <p>
          {search
            ? "No matching notes."
            : "Your notes are private. Add a thought or a list."}
        </p>
      ) : null}
      <div className="note-grid">
        {visible?.map((n) => (
          <article key={n.id} className={n.pinned ? "pinned" : ""}>
            <button className="note-preview" onClick={() => open(n)}>
              <strong>
                {n.pinned && <Pin size={16} aria-label="Pinned" />}{" "}
                {n.title || "Untitled"}
              </strong>
              <span>{n.body}</span>
              <small>
                Edited {new Date(n.updated_at!).toLocaleDateString()}
              </small>
            </button>
          </article>
        ))}
      </div>
      {draft && (
        <Modal
          title={draft.id ? "Edit note" : "New note"}
          close={() => {
            if (!busy) edit(null);
          }}
        >
          <form
            className="note-editor"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <label className="note-field">
              Title
              <input
                maxLength={180}
                value={draft.title}
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
            <label className="note-field">
              Note
              <textarea
                rows={8}
                maxLength={20000}
                placeholder="Write a note..."
                value={draft.body}
                onChange={(e) => edit({ ...draft, body: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={draft.pinned}
                onChange={(e) => edit({ ...draft, pinned: e.target.checked })}
              />{" "}
              Pin to top
            </label>
            {error && <p role="alert">{error}</p>}
            <div className="note-tools">
              {draft.id && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void save(true)}
                >
                  <Trash2 size={16} />
                  Delete
                </button>
              )}
              <button
                disabled={busy || !(draft.title.trim() || draft.body.trim())}
              >
                Save note
              </button>
            </div>
          </form>
        </Modal>
      )}
    </section>
  );
}
