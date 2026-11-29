"use client";

import { useEffect, useState } from "react";
import { usePlan } from "./state";
import { predictionPayload } from "./prediction-api";
import { number, type PredictionSession } from "./model";

const base = "/api/v1/neet/student";
async function read<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(base + path, { cache:"no-store", ...options });
  if (response.status === 204) return undefined as T;
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message ?? "The account request failed.");
  return body.data as T;
}
function json(method:string, payload?:unknown) {
  return { method, headers:{"Content-Type":"application/json"}, body:payload===undefined ? undefined : JSON.stringify(payload) };
}

export function SavePrediction({ session }: {session:PredictionSession}) {
  const [consent,setConsent] = useState(false);
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  if (!Object.values(session.historicalMatches ?? {}).some(item=>item.referenceClosingAir!==null)) return null;
  return <div className="neet-panel mt-3">
    <label className="neet-check"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>Save my rank and comparison in my student account.</label>
    <button className="button button-outline" disabled={!consent || busy} onClick={async ()=>{
      setBusy(true); setStatus("");
      try { await read("/history",json("POST",{consent:true,input:predictionPayload(session.input)})); setStatus("Saved to your account."); setConsent(false); }
      catch(error){setStatus((error as Error).message);}
      finally{setBusy(false);}
    }}>Save comparison</button>
    {status && <p className="field-hint mt-2" role="status">{status}</p>}
  </div>;
}

type Saved = { id:string; datasetVersion:string; createdAt:string; input:{year:number;rank:number;authority:string;course:string}; result:{
  items:{option:{id:string;course:string;round:string;quota:string;category:string};college:{name:string};actualClosingRank:number|null;classification:string}[];
} };
export function SavedPredictions() {
  const [items,setItems] = useState<Saved[]>();
  const [attempt,setAttempt] = useState(0);
  const [status,setStatus] = useState("");
  useEffect(()=>{
    let mounted=true;
    void read<{items:Saved[]}>("/history").then(data=>{if(mounted)setItems(data.items);}).catch(error=>{if(mounted)setStatus(error.message);});
    return ()=>{mounted=false;};
  },[attempt]);
  return <section className="neet-panel my-5"><h2>Saved to your account</h2>
    {status && <p role="status" className="field-hint my-2">{status}</p>}
    {items?.length === 0 && <p>No saved comparisons.</p>}
    {items?.map(item=><details key={item.id} className="neet-disclosure my-2">
      <summary>{item.input.year} · {item.input.course} · {item.input.authority} · AIR {number(item.input.rank)}</summary>
      <p>{new Date(item.createdAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})} · Dataset {item.datasetVersion}</p>
      <ul className="my-2 space-y-2">{item.result.items.map(record=><li key={record.option.id}>{record.college.name} · {record.option.course}, {record.option.round}, {record.option.quota}, {record.option.category} · {record.classification}{record.actualClosingRank===null ? "" : ` (${number(record.actualClosingRank)})`}</li>)}</ul>
      <button className="button button-outline" onClick={async ()=>{
        try { await read("/history/"+item.id,json("DELETE")); setAttempt(value=>value+1); setStatus("Saved comparison removed."); }
        catch(error){setStatus((error as Error).message);}
      }}>Delete saved comparison</button>
    </details>)}
  </section>;
}

export function AccountShortlist() {
  const local = usePlan("saved");
  const [consent,setConsent] = useState(false);
  const [status,setStatus] = useState("");
  const [busy,setBusy] = useState(false);
  async function sync(write: boolean) {
    setBusy(true); setStatus("");
    let completed = 0;
    try {
      if (write) {
        for (const collegeId of local.ids) {
          await read("/shortlist",json("PUT",{consent:true,collegeId,saved:true}));
          completed++;
        }
        setStatus(`${completed} college selections saved to your account.`);
      } else {
        const data = await read<{ids:string[]}>("/shortlist");
        local.update(Array.from(new Set([...local.ids,...data.ids])));
        setStatus(`${data.ids.length} account selections loaded.`);
      }
    } catch(error){setStatus((completed ? `${completed} saved before the error. ` : "")+(error as Error).message);}
    finally{setBusy(false);}
  }
  return <section className="neet-panel my-4"><h2>Account shortlist</h2>
    <label className="neet-check"><input type="checkbox" checked={consent} onChange={event=>setConsent(event.target.checked)}/>Copy my local shortlist into my account.</label>
    <div className="action-row"><button className="button button-outline" disabled={busy || !consent || !local.ids.length} onClick={()=>void sync(true)}>Save to account</button><button className="button button-outline" disabled={busy} onClick={()=>void sync(false)}>Load account shortlist</button></div>
    {status && <p role="status" className="field-hint mt-2">{status}</p>}
  </section>;
}
