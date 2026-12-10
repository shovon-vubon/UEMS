import { useEffect, useState, type FormEvent } from "react";
import { db, rows, type Workspace } from "../data";
import { Field } from "../common";
type Role = { code: string; label: string; branch_required: boolean };
type Assignment = {
  id: string;
  person: string;
  branch: string | null;
  role_code: string;
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
};
export default function Roles({
  w,
  refresh,
}: {
  w: Workspace;
  refresh: () => void;
}) {
  const [roles, setRoles] = useState<Role[]>([]),
    [list, setList] = useState<Assignment[]>([]),
    [role, setRole] = useState("branch_staff");
  const [person, setPerson] = useState(""),
    [page, setPage] = useState(0),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([
      rows(
        db.from("app_roles").select("*").eq("assignable", true).order("label"),
      ),
      rows(
        db
          .from("role_assignments")
          .select("*")
          .order("created_at", { ascending: false })
          .order("id")
          .range(page * 50, page * 50 + 50),
      ),
    ])
      .then(([r, a]) => {
        if (live) {
          setRoles(r);
          setList(a);
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [w, page]);
  const [scopeBranch, setScopeBranch] = useState("");
  const [decisions, setDecisions] = useState<
    { code: string; allowed: boolean }[]
  >([]);
  useEffect(() => {
    let active = true;
    setDecisions([]);
    if (person)
      void rows(
        db.rpc("review_permissions", {
          person_id: person,
          scope_branch: scopeBranch || null,
        }),
      )
        .then((data) => {
          if (active) setDecisions(data);
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    return () => {
      active = false;
    };
  }, [person, scopeBranch, w]);
  const scoped = roles.find((r) => r.code === role)?.branch_required;
  async function mutate(op: () => Promise<unknown>) {
    wait(true);
    fail("");
    try {
      await op();
      refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const date = (key: string) =>
      f.get(key) ? new Date(String(f.get(key))).toISOString() : null;
    void mutate(() =>
      rows(
        db.rpc("assign_role", {
          person_id: person,
          role_name: role,
          branch_id: scoped ? f.get("branch") : null,
          starts_at: date("start") || new Date().toISOString(),
          ends_at: date("end"),
        }),
      ),
    );
  }
  return (
    <>
      <form onSubmit={submit}>
        <Field name="Account">
          <select
            required
            value={person}
            onChange={(e) => {
              setPerson(e.target.value);
              if (
                w.people.find((p) => p.id === e.target.value)?.role === "viewer"
              )
                setRole("auditor");
            }}
          >
            <option value="">Choose an account</option>
            {w.people
              .filter((p) => p.active)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.display_name}
                </option>
              ))}
          </select>
        </Field>
        <Field name="Scoped role">
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {roles
              .filter(
                (r) =>
                  w.people.find((p) => p.id === person)?.role !== "viewer" ||
                  r.code === "auditor",
              )
              .map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
          </select>
        </Field>
        {scoped && (
          <Field name="Authorized branch">
            <select name="branch" required>
              {w.branches
                .filter(
                  (b) =>
                    b.active &&
                    w.members.some(
                      (m) => m.person === person && m.branch === b.id,
                    ),
                )
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
            </select>
          </Field>
        )}
        <Field name="Valid from (device time)">
          <input name="start" type="datetime-local" />
        </Field>
        <Field name="Valid until (device time)">
          <input name="end" type="datetime-local" />
        </Field>
        <button disabled={busy}>Assign role</button>
      </form>
      {person && (
        <section>
          <h2>Permission review</h2>
          <Field name="Review scope">
            <select
              value={scopeBranch}
              onChange={(e) => setScopeBranch(e.target.value)}
            >
              <option value="">Organization</option>
              {w.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </Field>
          <dl>
            {decisions.map((d) => (
              <div key={d.code}>
                <dt>{d.code}</dt>
                <dd>{d.allowed ? "Allowed" : "Denied"}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {error && <p role="alert">{error}</p>}
      {list.slice(0, 50).map((a) => (
        <article key={a.id}>
          <div>
            <strong>
              {w.people.find((p) => p.id === a.person)?.display_name}
            </strong>
            <small>
              {roles.find((r) => r.code === a.role_code)?.label} ·{" "}
              {w.branches.find((b) => b.id === a.branch)?.name ||
                "Organization"}{" "}
              · {new Date(a.valid_from).toLocaleString()} –{" "}
              {a.valid_until
                ? new Date(a.valid_until).toLocaleString()
                : "No expiry"}{" "}
              {a.revoked_at && "· Revoked"}
            </small>
          </div>
          {!a.revoked_at && (
            <button
              disabled={busy}
              onClick={() => {
                if (confirm("Revoke this assignment?"))
                  void mutate(() =>
                    rows(db.rpc("revoke_role", { assignment_id: a.id })),
                  );
              }}
            >
              Revoke
            </button>
          )}
        </article>
      ))}
      {page > 0 && (
        <button onClick={() => setPage(page - 1)}>Previous page</button>
      )}
      {list.length > 50 && (
        <button onClick={() => setPage(page + 1)}>Next page</button>
      )}
    </>
  );
}
