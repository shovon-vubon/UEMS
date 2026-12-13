import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { Field } from "../common";
import { admin, capability, db, rows, type Workspace } from "../data";
import StaffBrief from "./StaffBrief";

type Spec = {key:string; label:string; type:string; required:boolean; options?:string[]};
export type Revision = {template_id:string;version:number;heading:string;fields:Spec[]};
type Template = {id:string;name:string};
type Category = {id:string;name:string;requires_review:boolean};
type Draft = {id:string;title:string;body:string;version:number;template_id:string;template_version:number;report_values:Record<string,unknown>};
const keyOf = (r:Revision) => r.template_id + "/" + r.version;
export function Answers({fields,values}:{fields:Spec[];values:Record<string,unknown>}) {
  return <dl>{fields.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{Array.isArray(values[f.key]) ?
    <table><tbody>{(values[f.key] as string[][]).map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}</tr>)}</tbody></table>
    : String(values[f.key] ?? "—")}</dd></div>)}</dl>;
}
export default function ReportCentre({w,refresh}:{w:Workspace;refresh:()=>void}) {
  const [templates,setTemplates]=useState<Template[]>([]),[versions,setVersions]=useState<Revision[]>([]);
  const [categories,setCategories]=useState<Category[]>([]),[reviewers,setReviewers]=useState<string[]>([]);
  const [drafts,setDrafts]=useState<Draft[]>([]),[draftId,edit]=useState("");
  const [choice,choose]=useState(""),[category,selectCategory]=useState("");
  const [base,selectBase]=useState(""),[schema,design]=useState<Spec[]>([]);
  const [error,fail]=useState(""),[busy,wait]=useState(false),[reload,setReload]=useState(0);
  const draft=drafts.find(d=>d.id===draftId);
  const selected=versions.find(v=>keyOf(v)===(draft?draft.template_id+"/"+draft.template_version:choice));
  const author=capability(w,"reports.author");
  useEffect(()=>{
    let live=true;
    void Promise.all([
      rows(db.from("report_templates").select("id,name").order("name")),
      rows(db.from("report_template_versions").select("template_id,version,heading,fields").order("version",{ascending:false})),
      author?rows(db.from("record_categories").select("id,name,requires_review").order("name")):[],
      author?rows(db.rpc("record_reviewers")):[],
      author?rows(db.from("admin_records").select("id,title,body,version,template_id,template_version,report_values").not("template_id","is",null).eq("creator",w.me.id).eq("state","Draft").order("updated_at",{ascending:false}).limit(100)):[],
    ]).then(([t,v,c,r,d])=>{if(live){setTemplates(t);setVersions(v);setCategories(c);setReviewers(r.map((p:{person:string})=>p.person));setDrafts(d);}}).catch(e=>{if(live){fail(e.message);setVersions([]);setDrafts([]);setTemplates([]);setCategories([]);setReviewers([]);}});
    return ()=>{live=false;};
  },[w,author,reload]);
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f=new FormData(e.currentTarget);wait(true);fail("");
    try {
      if(f.has("templateName")){
        const prior=versions.find(v=>v.template_id===base);
        await rows(db.rpc("publish_report_template",{item:base||null,expected_version:prior?.version||0,label:f.get("templateName"),heading:f.get("heading"),fields:schema}));
      }else if(selected){
        const answers:Record<string,unknown>={};
        for(const spec of selected.fields){
          const raw=String(f.get("field_"+spec.key)??"");
          if(spec.type==="checkbox")answers[spec.key]=raw==="on";
          else if(raw)answers[spec.key]=spec.type==="number"?Number(raw):spec.type==="table"?raw.split(/\r?\n/).map(line=>line.split("\t")):raw;
        }
        const id=await rows(db.rpc("save_report_draft",{item:draft?.id||null,expected_version:draft?.version||0,category_id:category||null,review_person:f.get("reviewer")||null,template:selected.template_id,revision:selected.version,heading:f.get("heading"),remarks:f.get("remarks"),answers}));
        edit(id);
      }
      setReload(n=>n+1);refresh();
    } catch(e){fail((e as Error).message);}finally{wait(false);}
  }
  function field(i:number,patch:Partial<Spec>){design(schema.map((s,j)=>j===i?{...s,...patch}:s));}
  return <>
    {admin(w.me) && capability(w,"report.export") && <StaffBrief w={w}/>}
    {error&&<p role="alert">{error}</p>}
    {capability(w,"templates.manage")&&<details><summary>Design a report template</summary>
      <Field name="Revise template"><select value={base} onChange={e=>{selectBase(e.target.value);design(versions.find(v=>v.template_id===e.target.value)?.fields||[]);}}><option value="">New template</option>{templates.map(t=><option value={t.id} key={t.id}>{t.name}</option>)}</select></Field>
      <form onSubmit={submit} key={base}><Field name="Template name"><input name="templateName" readOnly={!!base} defaultValue={templates.find(t=>t.id===base)?.name} required maxLength={120}/></Field>
      <Field name="Document heading"><input name="heading" defaultValue={versions.find(v=>v.template_id===base)?.heading} required maxLength={180}/></Field>
      {schema.map((s,i)=><fieldset key={i}><legend>Field {i+1}</legend>
        <Field name="Field label"><input required value={s.label} onChange={e=>field(i,{label:e.target.value})}/></Field>
        <Field name="Field type"><select value={s.type} onChange={e=>{const next={...s,type:e.target.value};delete next.options;if(next.type==="choice")next.options=[];design(schema.map((v,j)=>i===j?next:v));}}>{["text","number","date","choice","checkbox","table"].map(t=><option key={t}>{t}</option>)}</select></Field>
        {s.type==="choice"&&<Field name="Choices, one per line"><textarea value={s.options?.join("\n")||""} onChange={e=>field(i,{options:e.target.value.split("\n")})}/></Field>}
        <label><input type="checkbox" checked={s.required} onChange={e=>field(i,{required:e.target.checked})}/>Required</label>
        <button type="button" onClick={()=>design(schema.filter((_,j)=>i!==j))}>Remove field</button>
      </fieldset>)}
      <button type="button" disabled={schema.length>=40} onClick={()=>design([...schema,{key:"f_"+crypto.randomUUID().replaceAll("-",""),type:"text",label:"",required:false}])}>Add field</button>
      <button disabled={busy||!schema.length}>Publish template version</button></form></details>}
    {author&&<>
      <Field name="Report draft"><select value={draftId} onChange={e=>edit(e.target.value)}><option value="">New report</option>{drafts.map(d=><option key={d.id} value={d.id}>{d.title}</option>)}</select></Field>
      {!draft&&<Field name="Report template"><select value={choice} onChange={e=>choose(e.target.value)}><option value="">Choose a version</option>{versions.map(v=><option key={keyOf(v)} value={keyOf(v)}>{templates.find(t=>t.id===v.template_id)?.name} · v{v.version}</option>)}</select></Field>}
      {selected&&<form key={(draft?.id||"new")+keyOf(selected)} onSubmit={submit}>
        {!draft&&<Field name="Category"><select value={category} onChange={e=>selectCategory(e.target.value)} required><option value="">Choose category</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        {!draft&&categories.find(c=>c.id===category)?.requires_review&&<Field name="Independent reviewer"><select name="reviewer" defaultValue="" required><option value="">Choose reviewer</option>{w.people.filter(p=>reviewers.includes(p.id)).map(p=><option key={p.id} value={p.id}>{p.display_name}</option>)}</select></Field>}
        <Field name="Report heading"><input name="heading" defaultValue={draft?.title||selected.heading} required maxLength={180}/></Field>
        {selected.fields.map(s=>{const val=draft?.report_values[s.key],name="field_"+s.key;return <Field key={s.key} name={s.label}>{s.type==="choice"?<select name={name} required={s.required} defaultValue={String(val??"")}><option value="">Select</option>{s.options?.map(o=><option key={o}>{o}</option>)}</select>:
          s.type==="table"?<textarea name={name} required={s.required} placeholder="One row per line, tab between cells" defaultValue={Array.isArray(val)?val.map(row=>row.join("\t")).join("\n"):""}/>:
          s.type==="checkbox"?<input type="checkbox" name={name} defaultChecked={val===true}/>:
          <input type={s.type} name={name} step={s.type==="number"?"any":undefined} defaultValue={String(val??"")} required={s.required}/>}</Field>;})}
        <Field name="Remarks"><textarea name="remarks" defaultValue={draft?.body}/></Field><button disabled={busy}>Save report draft</button>
      </form>}
      {selected&&draft&&<details><summary>Saved report preview</summary><h2>{draft.title}</h2><Answers fields={selected.fields} values={draft.report_values}/><p>{draft.body}</p></details>}
      <Link to="/admin/records">Submit and review saved reports</Link>
    </>}
  </>;
}
