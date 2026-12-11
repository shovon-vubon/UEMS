import { useEffect, useState, type FormEvent } from "react";
import { admin, capability, db, rows, type Workspace } from "../data";
import { Field } from "../common";
import History from "./History";
import DocumentExport from "./DocumentExport";
import { Answers, type Revision } from "./ReportCentre";
type Category = { id: string; name: string; requires_review: boolean };
type Entry = {
  id: string;
  title: string;
  body: string;
  category: string;
  creator: string;
  reviewer: string | null;
  state: string;
  version: number;
  requires_review: boolean;
  template_id?: string;
  template_version?: number;
  report_values?: Record<string,unknown>;
};
export default function Records({
  w,
  refresh,
}: {
  w: Workspace;
  refresh: () => void;
}) {
  const [reviewers, setReviewers] = useState<string[]>([]);
  const [schemas,setSchemas]=useState<Revision[]>([]);
  const [remarks,setRemarks]=useState<Record<string,string>>({});
  const [categories, setCategories] = useState<Category[]>([]),
    [entries, setEntries] = useState<Entry[]>([]),
    [category, choose] = useState("");
  const [query, search] = useState(""),
    [page, setPage] = useState(0),
    [editing, edit] = useState<Entry | null>(null),
    [state, filter] = useState("");
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let live = true;
    let q = db
      .from("admin_records")
      .select("*")
      .order("updated_at", { ascending: false })
      .order("id")
      .range(page * 50, page * 50 + 50);
    if (query.trim()) q = q.ilike("title", "%" + query.trim() + "%");
    if (state) q = q.eq("state", state);
    void Promise.all([
      rows(db.from("record_categories").select("*").order("name")),
      rows(q),
      capability(w, "records.write") ? rows(db.rpc("record_reviewers")) : [],
    ])
      .then(async ([c, r, candidates]) => {
        const ids=[...new Set(r.map((entry:Entry)=>entry.template_id).filter(Boolean))];
        const definitions=ids.length?await rows(db.from("report_template_versions").select("template_id,version,heading,fields").in("template_id",ids)):[];
        if (live) {
          setSchemas(definitions);
          setReviewers(candidates.map((r: { person: string }) => r.person));
          setCategories(c);
          setEntries(r);
        }
      })
      .catch((e) => {
        if (live) { setEntries([]); setSchemas([]); setReviewers([]); setCategories([]); fail(e.message); }
      });
    return () => {
      live = false;
    };
  }, [w, query, page, state]);
  async function act(fn: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await fn();
      edit(null);
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function form(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.has("category_name"))
      return void act(() =>
        rows(
          db.from("record_categories").insert({
            org: w.me.org,
            name: f.get("category_name"),
            requires_review: f.has("review"),
          }),
        ),
      );
    if (editing)
      return void act(() =>
        rows(
          db.rpc("change_admin_record", {
            item: editing.id,
            expected_version: editing.version,
            action_name: "Save",
            heading: f.get("title"),
            content: f.get("body"),
          }),
        ),
      );
    void act(() =>
      rows(
        db.rpc("create_admin_record", {
          category_id: category,
          heading: f.get("title"),
          content: f.get("body"),
          review_person: f.get("reviewer") || null,
        }),
      ),
    );
  }
  const actions = (r: Entry) =>
    r.creator === w.me.id
      ? r.state === "Draft"
        ? [r.requires_review ? "Submit" : "Publish"]
        : r.state === "Published"
          ? ["Archive"]
          : r.state === "Archived"
            ? ["Restore"]
            : []
      : r.reviewer === w.me.id && r.state === "Review"
        ? ["Approve", "Return"]
        : [];
  return (
    <>
      {error && <p role="alert">{error}</p>}
      {admin(w.me) && (
        <details>
          <summary>New record category</summary>
          <form onSubmit={form}>
            <Field name="Category name">
              <input name="category_name" maxLength={100} required />
            </Field>
            <label>
              <input type="checkbox" name="review" /> Requires independent
              review
            </label>
            <button disabled={busy}>Create category</button>
          </form>
        </details>
      )}
      {capability(w, "records.write") && (
        <form key={editing?.id || "new"} onSubmit={form}>
          {!editing && (
            <Field name="Record category">
              <select
                required
                value={category}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="">Choose a category</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!editing &&
            categories.find((c) => c.id === category)?.requires_review && (
              <Field name="Assigned reviewer">
                <select name="reviewer" required>
                  <option value="">Choose a reviewer</option>
                  {w.people
                    .filter((p) => reviewers.includes(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.display_name}
                      </option>
                    ))}
                </select>
              </Field>
            )}
          <Field name="Record title">
            <input
              name="title"
              maxLength={180}
              defaultValue={editing?.title}
              required
            />
          </Field>
          <Field name="Record text">
            <textarea
              name="body"
              maxLength={16000}
              defaultValue={editing?.body}
            />
          </Field>
          <button disabled={busy}>
            {editing ? "Save changes" : "Create draft"}
          </button>
          {editing && (
            <button type="button" onClick={() => edit(null)}>
              Cancel edit
            </button>
          )}
        </form>
      )}
      <div className="toolbar">
        <input
          aria-label="Search records"
          placeholder="Search records"
          value={query}
          onChange={(e) => {
            search(e.target.value);
            setPage(0);
          }}
        />
        <select
          aria-label="Record state"
          value={state}
          onChange={(e) => {
            filter(e.target.value);
            setPage(0);
          }}
        >
          {["", "Draft", "Review", "Published", "Archived"].map((s) => (
            <option key={s} value={s}>
              {s || "All states"}
            </option>
          ))}
        </select>
      </div>
      {!entries.length && <p>No accessible records match.</p>}
      {entries.slice(0, 50).map((r) => (
        <article key={r.id}>
          <div>
            <strong>{r.title}</strong>
            <small>
              {categories.find((c) => c.id === r.category)?.name} · {r.state} ·
              Version {r.version}
            </small>
            <p>{r.body}</p>
            {r.state === "Published" && capability(w,"report.export") && <DocumentExport key={w.me.id+r.id+r.version} requester={w.me.id} record={r.id} version={r.version}/>}
            {r.template_id && r.report_values && <Answers fields={schemas.find(s=>s.template_id===r.template_id && s.version===r.template_version)?.fields||[]} values={r.report_values}/>}
            {r.creator === w.me.id && (
              <History
                domain="admin_records"
                id={r.id}
                version={r.version}
                restore={
                  r.state === "Draft"
                    ? (source_version) =>
                        void act(() =>
                          rows(
                            db.rpc("restore_record_revision", {
                              item: r.id,
                              expected_version: r.version,
                              source_version,
                            }),
                          ),
                        )
                    : undefined
                }
              />
            )}
          </div>
          <div>
            {r.reviewer===w.me.id && r.state==="Review" && <Field name="Review remarks"><textarea maxLength={2000} value={remarks[r.id]||""} onChange={e=>setRemarks({...remarks,[r.id]:e.target.value})}/></Field>}
            {r.creator === w.me.id && r.state === "Draft" && (
              <button onClick={() => edit(r)}>Edit draft</button>
            )}
            {actions(r).map((a) => (
              <button
                disabled={busy}
                key={a}
                onClick={() => {
                  if (a === "Archive" && !confirm("Archive this record?"))
                    return;
                  void act(() =>
                    rows(
                          a==="Approve" || a==="Return" ? db.rpc("decide_record", {item:r.id, expected_version:r.version,approve:a==="Approve",remarks:remarks[r.id]||""}) : db.rpc("change_admin_record", {
                        item: r.id,
                        expected_version: r.version,
                        action_name: a,
                      }),
                    ),
                  );
                }}
              >
                {a}
              </button>
            ))}
          </div>
        </article>
      ))}
      {page > 0 && (
        <button onClick={() => setPage(page - 1)}>Previous page</button>
      )}
      {entries.length > 50 && (
        <button onClick={() => setPage(page + 1)}>Next page</button>
      )}
    </>
  );
}
