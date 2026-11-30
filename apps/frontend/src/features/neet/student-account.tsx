"use client";

import { useState } from "react";
import { usePlan } from "./state";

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
