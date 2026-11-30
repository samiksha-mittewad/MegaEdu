"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Skeleton } from "../ui/states";
import { useUnsavedChanges } from "../ui/use-unsaved";

const businessFields = [
  ["brandName", "Brand name", 100], ["businessName", "Official company name", 160],
  ["businessDescription", "Business description", 800], ["address", "Office address", 300],
  ["openingHours", "Approved opening hours", 150], ["phone", "Public phone, including + and country code", 16],
] as const;
const siteSchema = z.object({
  brandName: z.string().trim().min(2).max(100).optional(),
  businessName: z.string().trim().min(2).max(160).optional(),
  businessDescription: z.string().trim().min(10).max(800).optional(),
  address: z.string().trim().min(5).max(300).optional(),
  openingHours: z.string().trim().min(2).max(150).optional(),
  phone: z.string().regex(/^\+[1-9]\d{8,14}$/).optional(),
  email: z.email().optional(),
  whatsapp: z.string().regex(/^[1-9]\d{8,14}$/).optional(),
  social: z.array(z.object({ label: z.string().trim().min(1).max(40), url: z.url({ protocol: /^https$/ }) })).max(8).optional(),
  testimonials: z.array(z.object({ name: z.string().trim().min(1).max(100), quote: z.string().trim().min(1).max(800) })).max(12).optional(),
});

type SiteDraft = Required<z.infer<typeof siteSchema>>;
const empty: SiteDraft = { brandName: "", businessName: "", businessDescription: "", address: "", openingHours: "", phone: "", email: "", whatsapp: "", social: [], testimonials: [] };

function ContentEditor({ initial }: { initial: SiteDraft }) {
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState<{ text: string; error: boolean }>();
  const [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const publish = useRef<HTMLButtonElement>(null);
  const payload = useRef<z.infer<typeof siteSchema> | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  useUnsavedChanges(dirty);

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = siteSchema.safeParse(Object.fromEntries(Object.entries(draft).filter(([, value]) => typeof value !== "string" || value.trim())));
    if (!result.success) {
      setStatus({ error: true, text: "Check the email, international WhatsApp number, HTTPS links and testimonial fields." });
      return;
    }
    payload.current = result.data;
    void store();
  }

  async function store() {
    if (!payload.current) return;
    setBusy(true);
    setStatus(undefined);
    try {
      const response = await fetch("/api/v1/admin/content/business", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload.current) });
      if (!response.ok) {
        setStatus({ error: true, text: response.status === 422 ? "Check the supplied content fields." : "Saving failed. Check your admin session or try again." });
        return;
      }
      setSaved(draft);
      setStatus({ error: false, text: "Business details saved privately." });
    } catch { setStatus({ error: true, text: "Couldn’t reach the server. Your changes are still here." }); }
    finally { setBusy(false); }
  }

  async function publishAction(action: "publish" | "unpublish") {
    dialog.current?.close();
    setBusy(true);
    try {
      const response = await fetch("/api/v1/admin/content/business/" + action, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approved: true }) });
      if (!response.ok) throw new Error(response.status === 403 ? "Only an owner can publish or unpublish these details." : "Save a valid draft and try again.");
      setStatus({ error: false, text: action === "publish" ? "Business details published." : "Business details unpublished." });
    } catch (error) { setStatus({ error: true, text: error instanceof Error ? error.message : "Could not perform that action." }); }
    finally { setBusy(false); }
  }

  return <>
    <form className="editor-form" onSubmit={prepare}>
      <p className="field-hint">Changes appear on the public website after publishing.</p>
      <fieldset disabled={busy}>
        <legend>Business information</legend>
        <div className="form-grid">{businessFields.map(([key, label, limit]) => <label key={key} className="field-label">{label}
          <input className="field" maxLength={limit} value={draft[key]} onChange={event => setDraft({ ...draft, [key]: event.target.value })}/>
        </label>)}</div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Contact details</legend>
        <div className="form-grid">
          <label className="field-label">Public email<input className="field" type="email" value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })}/></label>
          <label className="field-label">WhatsApp number<input className="field" inputMode="tel" pattern="[1-9][0-9]{8,14}" value={draft.whatsapp} onChange={event => setDraft({ ...draft, whatsapp: event.target.value })}/><span className="field-hint">Include country code, using digits only.</span></label>
        </div>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Social links</legend>
        {draft.social.map((entry, index) => <div className="editor-row" key={index}>
          <div className="form-grid">
            <label className="field-label">Link label<input className="field" required maxLength={40} value={entry.label} onChange={event => setDraft({ ...draft, social: draft.social.map((item, i) => i === index ? { ...item, label: event.target.value } : item) })}/></label>
            <label className="field-label">HTTPS address<input className="field" type="url" required value={entry.url} onChange={event => setDraft({ ...draft, social: draft.social.map((item, i) => i === index ? { ...item, url: event.target.value } : item) })}/></label>
          </div>
          <button type="button" className="text-action" onClick={() => setDraft({ ...draft, social: draft.social.filter((_, i) => i !== index) })} aria-label={`Remove social link ${index + 1}`}>Remove link</button>
        </div>)}
        <button type="button" className="button button-outline" disabled={draft.social.length >= 8} onClick={() => setDraft({ ...draft, social: [...draft.social, { label: "", url: "" }] })}>Add link</button>
      </fieldset>
      <fieldset disabled={busy}>
        <legend>Approved testimonials</legend>
        {draft.testimonials.map((entry, index) => <div className="editor-row" key={index}>
          <label className="field-label">Display name<input className="field" required maxLength={100} value={entry.name} onChange={event => setDraft({ ...draft, testimonials: draft.testimonials.map((item, i) => i === index ? { ...item, name: event.target.value } : item) })}/></label>
          <label className="field-label">Quote<textarea className="field" required maxLength={800} rows={3} value={entry.quote} onChange={event => setDraft({ ...draft, testimonials: draft.testimonials.map((item, i) => i === index ? { ...item, quote: event.target.value } : item) })}/></label>
          <button type="button" className="text-action" onClick={() => setDraft({ ...draft, testimonials: draft.testimonials.filter((_, i) => i !== index) })} aria-label={`Remove testimonial ${index + 1}`}>Remove testimonial</button>
        </div>)}
        <button type="button" className="button button-outline" disabled={draft.testimonials.length >= 12} onClick={() => setDraft({ ...draft, testimonials: [...draft.testimonials, { name: "", quote: "" }] })}>Add testimonial</button>
      </fieldset>
      <div className="action-row">
        <button className="button" disabled={busy}>{busy ? "Working…" : "Save private draft"}</button>
        <button ref={publish} type="button" className="button button-outline" disabled={dirty || busy} onClick={() => dialog.current?.showModal()}>Review and publish</button>
        <button type="button" className="button button-outline" disabled={busy} onClick={() => { if (confirm("Unpublish the public business and contact information?")) void publishAction("unpublish"); }}>Unpublish</button>
        {dirty && <button type="button" className="button button-outline" disabled={busy} onClick={() => { setDraft(saved); setStatus(undefined); }}>Discard changes</button>}
      </div>
      {dirty && <p className="field-hint">You have unpublished changes.</p>}
      {status && <p className="feedback" data-tone={status.error ? "error" : "success"} role={status.error ? "alert" : "status"}>{status.text}</p>}
    </form>
    <dialog className="confirm-dialog" ref={dialog} aria-labelledby="publish-title" onClose={() => publish.current?.focus()}>
      <h3 id="publish-title">Publish website changes?</h3><p>Confirm the saved details are approved for the website.</p><dl>{businessFields.filter(([key]) => saved[key]).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{saved[key]}</dd></div>)}</dl>
      <div className="action-row"><button className="button button-outline" type="button" autoFocus onClick={() => dialog.current?.close()}>Cancel</button><button type="button" className="button" onClick={() => void publishAction("publish")}>Publish changes</button></div>
    </dialog>
  </>;
}

export function SiteEditor() {
  const [content, setContent] = useState<SiteDraft>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/v1/admin/content/business", { signal: controller.signal, cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = siteSchema.parse(await response.json());
        if (!controller.signal.aborted) setContent({ ...empty, ...data });
      })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt]);

  return <section id="admin-site" className="admin-leads">
    <h2>Business and contact information</h2>
      {failed ? <div className="feedback" data-tone="error" role="alert">Couldn’t load business settings. <button className="text-action" onClick={() => { setFailed(false); setAttempt(attempt + 1); }}>Retry</button></div>
        : content ? <ContentEditor initial={content}/> : <Skeleton label="Loading business settings"/>}
  </section>;
}
