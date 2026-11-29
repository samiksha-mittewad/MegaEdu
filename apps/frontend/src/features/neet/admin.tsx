"use client";

import { useRef, useState, type FormEvent } from "react";
import { BookOpen, Database, FileUp, Layers } from "lucide-react";
import { EmptyState } from "@/app/ui/states";
import { authorities } from "./model";
import { fieldLabels, fieldOptions, fieldsFor, initial, kinds, labels, parseCsv, rowKey, validateRecord, type DraftRecord, type RecordKind } from "./admin-model";
import { Notice, PageHeading, SelectField } from "./shared";
import { PageControls } from "./browse";

type Records = Record<RecordKind, DraftRecord[]>;
type Version = { id: string; origin: string; date: string; count: number; snapshot: Records };
const workflow = ["Select file", "Preview", "Map columns", "Validate", "Review errors", "Import summary", "Confirm"];
const optional = new Set(["hostel","other"]);

function RecordEditor({ kind, values, existing, onSave, onCancel }: { kind: RecordKind; values: DraftRecord; existing: Records; onSave: (row: DraftRecord) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState(values);
  const [errors, setErrors] = useState<Record<string,string>>({});
  function submit(event: FormEvent) {
    event.preventDefault();
    const result = validateRecord(kind, draft, existing.colleges.map(row => row.code));
    if (!result.data) { setErrors(result.errors ?? {}); return; }
    if (existing[kind].some(row => row !== values && rowKey(kind,row) === rowKey(kind,result.data))) {
      setErrors({ record: "A record with these key fields already exists." }); return;
    }
    onSave(result.data);
  }
  return <form className="neet-panel my-4" noValidate onSubmit={submit}>
    <h2>{Object.keys(values).length ? "Edit" : "Add"} local record</h2>
    <div className="neet-filter-grid my-4">{fieldsFor(kind).map(key => {
      const options = key === "collegeCode" ? Array.from(new Set(existing.colleges.map(row => row.code))) : fieldOptions[key];
      const update = (value: string) => setDraft(previous => ({ ...previous, [key]: value }));
      const fieldId = `draft-${key}`;
      return <label key={key} className="field-label" htmlFor={fieldId}>{fieldLabels[key]}
        {options ? <select id={fieldId} className="field" aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? fieldId+"-error" : undefined} value={draft[key] ?? ""} onChange={event => update(event.target.value)}><option value="">Select</option>{options.map(value => <option key={value}>{value}</option>)}</select>
          : <input id={fieldId} className="field" maxLength={300} aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? fieldId+"-error" : undefined} value={draft[key] ?? ""} onChange={event => update(event.target.value)}/>}
        {errors[key] && <span id={fieldId+"-error"} className="field-error">{errors[key]}</span>}
      </label>;
    })}</div>
    {errors.record && <p className="feedback" data-tone="error" role="alert">{errors.record}</p>}
    <div className="action-row"><button className="button">Save local draft</button><button className="button button-outline" type="button" onClick={onCancel}>Cancel</button></div>
  </form>;
}

function RecordsPanel({ kind, records, onChange }: { kind: RecordKind; records: Records; onChange: (rows: DraftRecord[]) => void }) {
  const [query,setQuery] = useState("");
  const [year,setYear] = useState("");
  const [authority,setAuthority] = useState("");
  const [editing,setEditing] = useState<DraftRecord>();
  const [page,setPage] = useState(1);
  const [status,setStatus] = useState("");
  const rows = records[kind];
  const unpaged = rows.filter(row => Object.values(row).join(" ").toLowerCase().includes(query.trim().toLowerCase()) && (!year || row.year === year) && (!authority || row.authority === authority));
  const size = 8;
  const current = Math.min(page,Math.max(1,Math.ceil(unpaged.length/size)));
  return <section>
    <div className="neet-toolbar"><h2>{labels[kind]}</h2><button type="button" className="button" onClick={() => setEditing({})}>Add record</button></div>
    {editing && <RecordEditor key={Object.keys(editing).length ? rowKey(kind,editing) : "new"} values={editing} existing={records} kind={kind} onCancel={() => setEditing(undefined)} onSave={record => {
      onChange(rows.includes(editing) ? rows.map(row => row === editing ? record : row) : [...rows,record]); setEditing(undefined); setStatus("Local draft saved.");
    }}/>}
    <div className="neet-filter-grid my-4"><label className="field-label">Search records<input type="search" className="field" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}/></label>
      {rows.some(row => row.year) && <SelectField label="Admission year" values={Array.from(new Set(rows.map(row => row.year))).sort()} value={year} onChange={value => { setYear(value); setPage(1); }}/>}
      {rows.some(row => row.authority) && <SelectField label="Authority" values={authorities} value={authority} onChange={value => { setAuthority(value); setPage(1); }}/>}
    </div>
    <p className="field-hint" role="status">{status} {unpaged.length} matching local records</p>
    {unpaged.length ? <div className="neet-table-wrap" role="region" tabIndex={0} aria-label={labels[kind]}>
      <table className="neet-table"><thead><tr>{fieldsFor(kind).map(key => <th key={key} scope="col">{fieldLabels[key]}</th>)}<th scope="col">Actions</th></tr></thead>
        <tbody>{unpaged.slice((current-1)*size,current*size).map(row => <tr key={rowKey(kind,row)}>{fieldsFor(kind).map(key => <td key={key}>{row[key] || "Not available"}</td>)}<td><button type="button" className="text-action" onClick={() => setEditing(row)}>Edit</button></td></tr>)}</tbody>
      </table>
    </div> : <EmptyState title="No matching draft records">Adjust the filters or add a local demo record.</EmptyState>}
    <PageControls count={unpaged.length} page={current} onPage={setPage} size={size}/>
  </section>;
}

function Importer({ records, onComplete }: { records: Records; onComplete: (kind: RecordKind, rows: DraftRecord[], filename: string) => void }) {
  const [step,setStep] = useState(0);
  const [kind,setKind] = useState<RecordKind>("colleges");
  const [file,setFile] = useState<File>();
  const [matrix,setMatrix] = useState<string[][]>([]);
  const [mapping,setMapping] = useState<Record<string,string>>({});
  const [checks,setChecks] = useState<{ accepted: DraftRecord[]; issues: string[] }>({ accepted: [], issues: [] });
  const [error,setError] = useState("");
  const [done,setDone] = useState("");
  const [busy,setBusy] = useState(false);
  const columnNames = matrix[0] ?? [];
  const complete = fieldsFor(kind).every(key => optional.has(key) || mapping[key]);
  async function read() {
    if (!file) return;
    setBusy(true); setError(""); setDone("");
    try {
      if (file.size > 1024*1024) throw new Error("Choose a file up to 1 MB.");
      const extension = file.name.split(".").at(-1)?.toLowerCase();
      let table: string[][];
      if (extension === "csv") table = parseCsv(await file.text());
      else if (extension === "xlsx") {
        const { readSheet } = await import("read-excel-file/browser");
        table = (await readSheet(file)).map(row => row.map(value => value == null ? "" : String(value)));
      } else throw new Error("Choose a CSV or Excel .xlsx file.");
      if (table.length < 2 || table.length > 501 || table.some(row => row.length > 40)) throw new Error("Include a header and 1–500 data rows, with up to 40 columns.");
      setMatrix(table);
      setMapping(Object.fromEntries(fieldsFor(kind).flatMap(key => {
        const index = table[0].findIndex(value => [key,fieldLabels[key]].some(label => value.trim().toLowerCase() === label.toLowerCase()));
        return index < 0 ? [] : [[key,String(index)]];
      })));
      setStep(1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Unable to read this file."); }
    finally { setBusy(false); }
  }
  function check() {
    const issues: string[] = [];
    const accepted: DraftRecord[] = [];
    const seen = new Set(records[kind].map(row => rowKey(kind,row)));
    const known = records.colleges.map(row => row.code);
    for (const [index,row] of matrix.slice(1).entries()) {
      const values = Object.fromEntries(fieldsFor(kind).map(key => [key, mapping[key] ? (row[Number(mapping[key])] ?? "").trim() : ""]));
      const result = validateRecord(kind,values,known);
      if (!result.data) { issues.push(`Row ${index+2}: ${Object.entries(result.errors ?? {}).map(([key,message]) => `${fieldLabels[key] ?? key}: ${message}`).join(" ")}`); continue; }
      const key = rowKey(kind,result.data);
      if (seen.has(key)) { issues.push(`Row ${index+2}: Duplicate record.`); continue; }
      seen.add(key); accepted.push(result.data);
    }
    setChecks({ accepted,issues }); setStep(4);
  }
  return <section className="neet-panel">
    <h2>Dataset import</h2><p className="field-hint">Files are parsed locally and valid rows only enter the temporary admin workspace. No file or data is uploaded.</p>
    <ol className="neet-import-steps">{workflow.map((label,index) => <li key={label} aria-current={index===step ? "step" : undefined}>{index+1}. {label}</li>)}</ol>
    {done && <p role="status" className="feedback" data-tone="success">{done}</p>}
    {step===0 && <div className="neet-filter-grid"><label className="field-label">Dataset<select className="field" value={kind} onChange={event=>setKind(event.target.value as RecordKind)}>{kinds.map(value => <option key={value} value={value}>{labels[value]}</option>)}</select></label><label className="field-label">CSV or Excel file<input className="field" type="file" accept=".csv,.xlsx" onChange={event=>setFile(event.target.files?.[0])}/></label></div>}
    {step===1 && <><p>Preview · {matrix.length-1} data rows</p><div className="neet-table-wrap" role="region" aria-label="Import preview" tabIndex={0}><table className="neet-table"><thead><tr>{columnNames.map((value,index)=><th key={index} scope="col">{value || `Column ${index+1}`}</th>)}</tr></thead><tbody>{matrix.slice(1,6).map((row,index)=><tr key={index}>{columnNames.map((_,col)=><td key={col}>{row[col] ?? ""}</td>)}</tr>)}</tbody></table></div></>}
    {step===2 && <div className="neet-filter-grid">{fieldsFor(kind).map(key=><label className="field-label" key={key}>{fieldLabels[key]}<select className="field" value={mapping[key] ?? ""} onChange={event=>setMapping(previous=>({...previous,[key]:event.target.value}))}><option value="">Unmapped</option>{columnNames.map((value,index)=><option key={index} value={index}>{index+1}. {value || "Untitled"}</option>)}</select></label>)}</div>}
    {step===3 && <p>Check mapped columns, field formats, rank ranges, college codes and duplicate records.</p>}
    {step===4 && <><p>{checks.accepted.length} valid · {checks.issues.length} need attention</p>{checks.issues.length > 0 && <ul className="neet-import-errors">{checks.issues.map(issue=><li key={issue}>{issue}</li>)}</ul>}</>}
    {step===5 && <p>{checks.accepted.length} valid {labels[kind].toLowerCase()} records will be included. {checks.issues.length} invalid or duplicate rows will be skipped.</p>}
    {step===6 && <Notice>Confirm a simulated import of {checks.accepted.length} rows. It creates an unpublished version in this tab only.</Notice>}
    {error && <p role="alert" className="feedback" data-tone="error">{error}</p>}
    <div className="action-row mt-4">
      {step>0 && <button type="button" className="button button-outline" onClick={()=>setStep(step-1)}>Back</button>}
      <button type="button" className="button" disabled={busy || (step===0 && !file) || (step===2 && (!complete || new Set(Object.values(mapping).filter(Boolean)).size !== Object.values(mapping).filter(Boolean).length)) || (step>=4 && !checks.accepted.length)} onClick={()=>{
        if (step===0) void read();
        else if (step===3) check();
        else if (step===6) { onComplete(kind,checks.accepted,file?.name ?? "Local file"); setDone(`Simulated import completed for ${checks.accepted.length} rows.`); setStep(0); setFile(undefined); }
        else setStep(step+1);
      }}>{busy ? "Reading file…" : step===3 ? "Validate records" : step===6 ? "Confirm simulated import" : "Continue"}</button>
    </div>
  </section>;
}

export function AdminNeet() {
  const [records,setRecords] = useState(initial);
  const [tab,setTab] = useState<RecordKind|"overview"|"import"|"versions">("overview");
  const [versions,setVersions] = useState<Version[]>([{ id:"demo-v1",origin:"Built-in synthetic fixture",date:"",count:Object.values(initial).reduce((sum,rows)=>sum+rows.length,0),snapshot:initial }]);
  const [active,setActive] = useState("demo-v1");
  const [rollback,setRollback] = useState<Version>();
  const [status,setStatus] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const tabs = [{id:"overview",label:"Overview"}, ...kinds.map(kind=>({id:kind,label:labels[kind]})),{id:"import",label:"Import dataset"},{id:"versions",label:"Versions"}] as const;
  return <div className="neet-workspace">
    <PageHeading title="NEET predictor management" description="Review synthetic datasets and rehearse catalogue and import workflows."/>
    <Notice>Changes are temporary local drafts. Publication and production usage tracking are unavailable.</Notice>
    <nav className="neet-tabs my-4" aria-label="Predictor management">{tabs.map(item=><button type="button" key={item.id} aria-current={tab===item.id ? "page" : undefined} onClick={()=>setTab(item.id as typeof tab)}>{item.label}</button>)}</nav>
    {tab==="overview" && <><h2 className="mb-4">Demonstration metrics</h2><div className="admin-metric-grid">{[
      [Database,"Medical college records",records.colleges.length],[Layers,"Historical cutoffs",records.cutoffs.length],
      [BookOpen,"Authorities",authorities.length],[FileUp,"Dataset versions",versions.length],
    ].map(([Icon,label,value])=>{ const MetricIcon=Icon as typeof Database; return <article key={label as string}><MetricIcon aria-hidden="true" size={20}/><h3>{label as string}</h3><strong>{value as number}</strong></article>; })}</div><div className="neet-panel my-4"><h2>Dataset status</h2><p>{active} · Synthetic and unverified</p><p>Predictor usage: not collected in this phase.</p></div></>}
    {kinds.includes(tab as RecordKind) && <RecordsPanel key={tab} kind={tab as RecordKind} records={records} onChange={rows=>setRecords(current=>({...current,[tab]:rows}))}/>}
    {tab==="import" && <Importer records={records} onComplete={(kind,rows,filename)=>{
      const snapshot = {...records,[kind]:[...records[kind],...rows]};
      const id = `demo-v${versions.length+1}`;
      setRecords(snapshot); setActive(id);
      setVersions(current=>[...current,{id,origin:filename,date:new Date().toISOString(),count:rows.length,snapshot}]);
    }}/>}
    {tab==="versions" && <section><h2>Import and version history</h2><p className="field-hint" role="status">{status || `Active snapshot: ${active}`}</p>
      <div className="neet-table-wrap mt-3" role="region" aria-label="Dataset versions" tabIndex={0}><table className="neet-table"><thead><tr>{["Version","Source","Date","Records","Validation","Review","Publication","Action"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{versions.map(version=><tr key={version.id}><th scope="row">{version.id}</th><td>{version.origin}</td><td>{version.date ? new Date(version.date).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}) : "Built in"}</td><td>{version.count}</td><td>{version.date ? "Demo validation passed" : "Synthetic fixture"}</td><td>Not reviewed</td><td>Unpublished</td><td><button className="text-action" type="button" onClick={()=>{setRollback(version);dialog.current?.showModal();}}>Restore snapshot</button></td></tr>)}</tbody>
      </table></div>
      <dialog className="confirm-dialog" ref={dialog} aria-labelledby="rollback-title"><h3 id="rollback-title">Restore {rollback?.id}?</h3><p>This replaces the current local drafts with the selected snapshot. It does not publish anything.</p><div className="action-row"><button type="button" className="button button-outline" onClick={()=>dialog.current?.close()}>Cancel</button><button type="button" className="button" onClick={()=>{if (rollback) {setRecords(rollback.snapshot);setActive(rollback.id);setStatus(`Restored ${rollback.id}.`);}dialog.current?.close();}}>Restore</button></div></dialog>
    </section>}
  </div>;
}
