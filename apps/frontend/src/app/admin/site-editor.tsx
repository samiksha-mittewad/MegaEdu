"use client";
import { useEffect, useState } from "react";

export function SiteEditor() {
  const [value, setValue] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/public/site", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        setValue(JSON.stringify((await response.json()).content, null, 2));
      }).catch(() => { if (!controller.signal.aborted) setMessage("Couldn’t load published settings."); });
    return () => controller.abort();
  }, []);
  return <section id="admin-site" className="admin-leads">
    <details><summary className="cursor-pointer text-xl font-bold">Website content</summary>
      <form className="mt-4 space-y-3" onSubmit={async event => {
        event.preventDefault();
        setBusy(true);
        setMessage("");
        try {
          const body = JSON.stringify(JSON.parse(value));
          const response = await fetch("/api/v1/admin/site", { method: "PUT", headers: { "Content-Type": "application/json" }, body });
          setMessage(response.ok ? "Website content published." : response.status === 422 ? "Check the contact details, link formats and testimonial fields." : "Publishing failed. Check your admin session.");
        } catch { setMessage("Enter valid JSON and try again."); }
        finally { setBusy(false); }
      }}>
        <p className="text-sm text-slate-600">Add approved details only. Use email, whatsapp (international digits only), social (label and HTTPS url), and testimonials (name and quote).</p>
        <label className="block">Public settings<textarea value={value} onChange={event => setValue(event.target.value)} rows={8} className="mt-1 block w-full rounded-lg border border-slate-300 p-3 font-mono text-sm" spellCheck={false}/></label>
        <button className="button" disabled={busy || !value}>{busy ? "Publishing…" : "Publish approved content"}</button>
        <p role="status">{message}</p>
      </form>
    </details>
  </section>;
}
