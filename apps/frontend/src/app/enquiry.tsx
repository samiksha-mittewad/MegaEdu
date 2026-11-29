"use client";
import { useState, type FormEvent } from "react";

export function Enquiry() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reference, setReference] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (response.status === 422) {
        setError("Check your contact details and try again.");
        return;
      }
      if (!response.ok) throw new Error();
      setReference((await response.json()).data.reference);
    } catch {
      setError("We couldn’t send your enquiry. Please try again shortly.");
    } finally {
      setBusy(false);
    }
  }
  const field = "mt-2 block min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm font-normal text-slate-900 focus:border-blue-600 focus:outline-2 focus:outline-blue-600";
  if (reference) return <div id="counselling-form" tabIndex={-1} className="scroll-mt-28 rounded-xl bg-white p-6 text-slate-900" role="status">Enquiry received. Your reference is {reference}.</div>;
  return <form id="counselling-form" tabIndex={-1} aria-labelledby="enquiry-title" className="grid min-w-0 w-full scroll-mt-28 gap-4 rounded-2xl bg-white p-5 text-sm font-semibold text-slate-900 shadow-xl sm:grid-cols-2 sm:p-8" onSubmit={submit}>
    <div className="sm:col-span-2">
      <h3 id="enquiry-title" className="text-2xl font-bold tracking-tight">Request a callback</h3>
      <p className="mt-1 font-normal text-slate-600">Leave your details and we’ll contact you about counselling.</p>
    </div>
    <label>Full name<input className={field} name="name" required minLength={2} maxLength={100} autoComplete="name"/></label>
    <label>Email<input className={field} name="email" type="email" required autoComplete="email"/></label>
    <label>Phone<input className={field} name="phone" type="tel" required minLength={8} maxLength={20} autoComplete="tel"/></label>
    <label>Entrance exam<select className={field} name="exam" required defaultValue=""><option value="" disabled>Choose an exam</option><option>NEET</option><option>JEE</option><option value="MHT_CET">MHT-CET</option><option value="OTHER">Other / undecided</option></select></label>
    <button className="button mt-2 min-h-12 justify-center sm:col-span-2" disabled={busy}>{busy ? "Sending…" : "Request counselling"}</button>
    {error && <div className="sm:col-span-2" role="alert">{error}</div>}
  </form>;
}
