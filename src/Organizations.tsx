import { useEffect, useState } from "react";
import { db, api, rows, type Workspace } from "./data";
import { Field, Modal } from "./common";
export default function Organizations({ w }: { w: Workspace }) {
  const [list, set] = useState<{ id: string; name: string; active: boolean; version:number }[]>(
      [],
    ),
    [form, show] = useState(false),
    [error, err] = useState("");
  async function load() {
    try {
      set(await rows(db.rpc("organization_directory")));
    } catch (e) {
      err((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <section>
      <h2>Organizations</h2>
      {error && <p role="alert">{error}</p>}
      <button onClick={() => show(true)}>Create organization</button>
      {list.map((o) => (
        <article key={o.id}>
          <strong>{o.name}</strong>
          {o.id !== w.org.id && (
            <button
              onClick={async () => {
                if (!confirm("Change access for this organization?")) return;
                try {
                  await rows(
                    db.rpc("set_organization_active", {
                      item:o.id,expected_version:o.version,
                      enabled: !o.active,
                    }),
                  );
                  await load();
                } catch (e) {
                  err((e as Error).message);
                }
              }}
            >
              {o.active ? "Deactivate" : "Activate"}
            </button>
          )}
        </article>
      ))}
      {form && (
        <Modal title="Create organization" close={() => show(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              try {
                await api("organization", Object.fromEntries(f));
                show(false);
                await load();
              } catch (e) {
                err((e as Error).message);
              }
            }}
          >
            <Field name="Organization name">
              <input name="org_name" required />
            </Field>
            <Field name="Administrator name">
              <input name="display_name" required />
            </Field>
            <Field name="Administrator username">
              <input name="username" required />
            </Field>
            <Field name="Initial password">
              <input name="password" type="password" minLength={12} required />
            </Field>
            {error && <p role="alert">{error}</p>}
            <button>Create</button>
          </form>
        </Modal>
      )}
    </section>
  );
}
