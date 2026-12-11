import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { db, rows, type Workspace } from "../data";
import { Field } from "../common";

type Period = { id: string; name: string; starts: string; ends: string; archived: boolean; version: number };
type Entry = { id: string; title: string; state: string; version: number; planned_from: string; planned_until: string; estimated: boolean };
export default function Planner({ w, refresh }: { w: Workspace; refresh: () => void }) {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [periodId, selectPeriod] = useState("");
  const [drafts, setDrafts] = useState<Pick<Entry,"id"|"title"|"version">[]>([]);
  const [entries, setEntries] = useState<Omit<Entry,"version">[]>([]);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, reload] = useState(0);
  const period = periods.find(p => p.id === periodId);
  useEffect(() => {
    let current = true;
    void Promise.all([
      rows(db.from("annual_periods").select("*").order("starts", {ascending:false})),
      rows(db.from("admin_records").select("id,title,version").eq("creator",w.me.id).eq("state","Draft").order("updated_at",{ascending:false}).limit(100)),
      periodId ? rows(db.from("admin_records").select("id,title,state,planned_from,planned_until,estimated").eq("period_id",periodId).order("planned_from").order("id").range(page*50,page*50+50)) : [],
    ]).then(([all, available, planned]) => {
      if (current) { setPeriods(all); setDrafts(available); setEntries(planned); if (!periodId && all.length) selectPeriod(all[0].id); }
    }).catch(e => { if (current) { setPeriods([]); setDrafts([]); setEntries([]); setError(e.message); } });
    return () => { current = false; };
  }, [w, periodId, page, revision]);
  async function save(name: string, args: Record<string,unknown>) {
    setBusy(true); setError("");
    try {
      const result = await rows(db.rpc(name,args));
      if (name === "create_annual_period") { selectPeriod(result); setPage(0); }
      reload(n => n+1); refresh();
    } catch(e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.has("label")) return void save("create_annual_period",{label:f.get("label"),first_day:f.get("first"),last_day:f.get("last")});
    const draft = drafts.find(d => d.id === f.get("item"));
    if (draft && period) void save("plan_admin_record",{item:draft.id,expected_version:draft.version,period:period.id,first_day:f.get("first"),last_day:f.get("last"),approximate:f.has("estimated"),branch_id:f.get("branch") || null});
  }
  return <>
    {error && <p role="alert">{error}</p>}
    <details><summary>Create annual period</summary><form onSubmit={submit}>
      <Field name="Period name"><input name="label" required maxLength={100}/></Field>
      <Field name="First day"><input type="date" name="first" required/></Field>
      <Field name="Last day"><input type="date" name="last" required/></Field>
      <button disabled={busy}>Create period</button>
    </form></details>
    {!!periods.length && <Field name="Annual period"><select value={periodId} onChange={e=>{ selectPeriod(e.target.value); setEntries([]); setPage(0); }}>
      {periods.map(p=><option key={p.id} value={p.id}>{p.name}{p.archived?" (archived)":""}</option>)}
    </select></Field>}
    {period && <>
      <p>{period.starts} – {period.ends}</p>
      <button disabled={busy} onClick={()=>void save("archive_annual_period",{item:period.id,expected_version:period.version,archiving:!period.archived})}>{period.archived?"Reopen period":"Archive period"}</button>
      {!period.archived && <details><summary>Schedule a draft</summary><Link to="/admin/records">Create or edit a record</Link>
        <form key={period.id} onSubmit={submit}>
          <Field name="Draft record"><select name="item" required defaultValue=""><option value="">Choose draft</option>{drafts.map(d=><option value={d.id} key={d.id}>{d.title}</option>)}</select></Field>
          <Field name="From"><input type="date" name="first" min={period.starts} max={period.ends} required/></Field>
          <Field name="Through"><input type="date" name="last" min={period.starts} max={period.ends} required/></Field>
          <Field name="Branch"><select name="branch"><option value="">Organization</option>{w.branches.filter(b=>b.active).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></Field>
          <label><input type="checkbox" name="estimated"/> Estimated dates</label><button disabled={busy}>Save schedule</button>
        </form></details>}
      <table><thead><tr><th>Dates</th><th>Administrative record</th><th>Status</th></tr></thead><tbody>
        {entries.slice(0,50).map(r=><tr key={r.id}><td>{r.planned_from} – {r.planned_until}{r.estimated?" (estimated)":""}</td><td>{r.title}</td><td>{r.state}</td></tr>)}
      </tbody></table>
      {!entries.length && <p>No accessible records for this period.</p>}
      {page>0 && <button onClick={()=>setPage(page-1)}>Previous page</button>}
      {entries.length>50 && <button onClick={()=>setPage(page+1)}>Next page</button>}
    </>}
  </>;
}
