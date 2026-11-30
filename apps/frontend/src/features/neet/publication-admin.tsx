"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { EmptyState, Skeleton } from "@/app/ui/states";
import { PageHeading } from "./shared";

type Version = { version: string; checksum: string; createdAt: string; approvedAt: string | null };
type Registry = { activeVersion: string | null; items: Version[] };
type Review = { version: string; collegeCount: number; optionCount: number; cutoffCount: number; years: number[]; documents: {url:string;sha256:string}[]; cutoffPreview: {optionId:string;year:number;rankType:string;openingRank:number;closingRank:number}[] };
type Action = "approve" | "publish" | "rollback";
const endpoint = "/api/v1/admin/neet/datasets";
async function call<T>(url: string, payload?: unknown): Promise<T> {
  const response = await fetch(url, payload === undefined ? { cache:"no-store" } : {
    method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(payload),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error?.message ?? `Request failed (${response.status}).`);
  return body.data as T;
}

export function PublicationAdmin() {
  const [registry, setRegistry] = useState<Registry>();
  const [review, setReview] = useState<Review>();
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{text:string; error?:boolean}>();
  const [pending, setPending] = useState<{version:string; action:Action}>();
  const [checked, setChecked] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let current = true;
    void call<Registry>(endpoint).then(data => { if (current) setRegistry(data); }).catch(error => {
      if (current) setMessage({text:error.message,error:true});
    });
    return () => { current = false; };
  },[attempt]);
  async function stage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("dataset");
    if (!(file instanceof File) || !file.size || file.size > 30_000_000) {
      setMessage({text:"Choose a normalized JSON dataset up to 30 MB.",error:true}); return;
    }
    setBusy(true);
    try {
      const result = await call<{version:string;repeated:boolean}>(endpoint, JSON.parse(await file.text()));
      setMessage({text:result.repeated ? `${result.version} is already staged.` : `${result.version} staged for independent review.`});
      form.reset(); setAttempt(value=>value+1);
    } catch (error) { setMessage({text:(error as Error).message,error:true}); }
    finally { setBusy(false); }
  }
  async function update() {
    if (!pending) return;
    dialog.current?.close();
    setBusy(true);
    try {
      await call(endpoint + "/" + pending.action, pending.action === "approve" ? {version:pending.version,reviewedSourceDocuments:checked} : {version:pending.version});
      setMessage({text:`Dataset ${pending.version}: ${pending.action} completed.`});
      setAttempt(value=>value+1);
    } catch (error) { setMessage({text:(error as Error).message,error:true}); }
    finally { setBusy(false); }
  }
  function confirm(version: string, action: Action) {
    setPending({version,action}); setChecked(false); dialog.current?.showModal();
  }
  return <div className="neet-workspace">
    <PageHeading title="NEET dataset publication" description="Stage normalized records, verify source documents, and activate reviewed dataset versions."/>
    {message && <p className="feedback mb-4" data-tone={message.error ? "error" : "success"} role={message.error ? "alert" : "status"}>{message.text}</p>}
    <form className="neet-panel my-4" onSubmit={stage}>
      <h2>Stage reviewed aggregates</h2><p className="field-hint my-2">Use the normalized JSON produced by the data pipeline. Upload only aggregate cutoff records and official source checksums.</p>
      <div className="neet-add"><label className="field-label">Dataset JSON<input type="file" className="field" name="dataset" accept=".json" required/></label><button className="button" disabled={busy}>Stage dataset</button></div>
    </form>
    <section className="neet-panel">
      <h2>Dataset versions</h2><p className="my-2">Active version: {registry?.activeVersion ?? "None"}</p>
      {!registry && !message && <Skeleton label="Loading dataset versions"/>}
      {!!registry && registry.items.length === 0 && <EmptyState title="No datasets staged">Use the ingestion pipeline to prepare official aggregate records.</EmptyState>}
      {!!registry?.items.length && <div className="neet-table-wrap" role="region" aria-label="Dataset versions" tabIndex={0}><table className="neet-table">
        <thead><tr><th scope="col">Version</th><th scope="col">Review state</th><th scope="col">Actions</th></tr></thead>
        <tbody>{registry.items.map(item=><tr key={item.version}>
          <th scope="row">{item.version}</th><td>{item.approvedAt ? "Approved" : "Requires review"}</td>
          <td><div className="action-row"><button className="button button-outline" disabled={busy} onClick={async () => {
            try { setReview(await call<Review>(endpoint+"/"+item.version)); }
            catch (error) { setMessage({text:(error as Error).message,error:true}); }
          }}>Review manifest</button>
          {!item.approvedAt && <button className="button button-outline" disabled={busy || review?.version !== item.version} onClick={()=>confirm(item.version,"approve")}>Approve</button>}
          {item.approvedAt && item.version !== registry.activeVersion && <><button className="button" disabled={busy} onClick={()=>confirm(item.version,"publish")}>Publish</button><button className="button button-outline" disabled={busy} onClick={()=>confirm(item.version,"rollback")}>Restore</button></>}
          </div></td></tr>)}</tbody>
      </table></div>}
    </section>
    {review && <section className="neet-panel my-4" aria-label="Dataset review">
      <h2>Manifest for {review.version}</h2><p>{review.collegeCount} colleges · {review.optionCount} seat cohorts · {review.cutoffCount} cutoff rows</p><p>Years: {review.years.join(", ")}</p>
      <ul className="my-3 space-y-3">{review.documents.map(document=><li key={document.sha256}><a className="text-action" href={document.url}>Official publication</a><p className="field-hint break-all">SHA-256 {document.sha256}</p></li>)}</ul>
      <div className="neet-table-wrap" role="region" aria-label="First 25 staged cutoffs" tabIndex={0}>
        <table className="neet-table"><thead><tr>{["Seat cohort","Year","Rank type","Opening","Closing"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
          {review.cutoffPreview.map(row=><tr key={`${row.optionId}-${row.year}-${row.rankType}`}><th scope="row">{row.optionId}</th><td>{row.year}</td><td>{row.rankType}</td><td>{row.openingRank}</td><td>{row.closingRank}</td></tr>)}
        </tbody></table>
      </div>
    </section>}
    <dialog className="confirm-dialog" ref={dialog} aria-labelledby="dataset-action"><h3 id="dataset-action">Confirm {pending?.action} for {pending?.version}</h3>
      {pending?.action === "approve" && <label className="neet-check"><input type="checkbox" checked={checked} onChange={event=>setChecked(event.target.checked)}/>I checked the official files and reconciled the aggregate cutoffs.</label>}
      <p>Publication and restoration change the version shown in the public historical cutoff browser.</p><div className="action-row"><button className="button button-outline" onClick={()=>dialog.current?.close()}>Cancel</button><button className="button" disabled={busy || (pending?.action === "approve" && !checked)} onClick={()=>void update()}>Confirm</button></div>
    </dialog>
  </div>;
}
