"use client";

import Image from "next/image";
import { useEffect, useState, type FormEvent } from "react";

const base = "/api/v1/admin/content/library";
const categories = ["Branding", "Leadership", "Office", "Student achievement", "Felicitation", "Brochure", "Announcement"];
const labels: Record<string, string> = {
  DRAFT: "Draft", PENDING: "Pending review", APPROVED: "Approved", PUBLISHED: "Published", UNPUBLISHED: "Unpublished", ARCHIVED: "Archived",
};
type Details = { id: string; phase: string; withdrawnAt: string | null; token?: string; verified: boolean };
type Media = Details & { kind: "media"; caption: string; category: string; width: number; height: number };
type Story = Details & { kind: "achievement"; displayName: string; college: string; course: string; description: string; year: number | null; mediaId: string | null };
type Library = { owner: boolean; items: (Media | Story)[] };

async function request(path: string, init?: RequestInit) {
  const response = await fetch(base + path, { ...init, cache: "no-store" });
  if (response.ok) return response;
  const reason: Record<number, string> = {
    401: "Sign in again to use Website Content.", 403: "An owner must perform this action.",
    409: "This action is unavailable in the current review state. Refresh and review the record.",
    413: "The image exceeds 8 MB.", 415: "Choose a valid JPEG, PNG or WebP photograph.",
    422: "Check the details, file and consent. A withdrawn record requires new consent dated after withdrawal.",
  };
  throw new Error(reason[response.status] ?? "The library could not complete this request.");
}
function json(value: unknown): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
}
function field(data: FormData, name: string) { return String(data.get(name) ?? "").trim(); }

export function MediaLibrary() {
  const [data, setData] = useState<Library>();
  const [mode, setMode] = useState<"media" | "achievement">("media");
  const [editing, setEditing] = useState<string>();
  const [notice, setNotice] = useState("");
  const [failure, setFailure] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    request("/", { signal: controller.signal }).then(response => response.json()).then(setData)
      .catch(error => { if (!controller.signal.aborted) setFailure(error.message); });
    return () => controller.abort();
  }, []);
  async function run(path: string, init: RequestInit, message: string) {
    setBusy(true);
    setFailure("");
    setNotice("");
    try {
      await request(path, init);
      setData(await (await request("/")).json());
      setNotice(message);
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Please try again.");
      return false;
    } finally { setBusy(false); }
  }
  const current = data?.items.find(item => item.id === editing);
  const pictures = data?.items.filter((item): item is Media => item.kind === "media" && item.phase === "PUBLISHED") ?? [];
  const list = data?.items.filter(item => item.kind === mode && (item.kind === "media" ? item.caption : item.displayName + " " + item.college)
    .toLowerCase().includes(filter.toLowerCase())) ?? [];

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    if (mode === "media") {
      const details = { caption: field(fields, "caption"), category: field(fields, "category") };
      if (current) {
        if (await run("/media/" + current.id + "/edit", json(details), "Photo details saved as a draft.")) setEditing(undefined);
      } else {
        const file = fields.get("file");
        if (!(file instanceof File) || !file.size) return;
        if (file.size > 8 * 1024 * 1024) { setFailure("The image exceeds 8 MB."); return; }
        if (await run("/media/upload?" + new URLSearchParams(details), { method: "POST", headers: { "Content-Type": file.type }, body: file }, "Photo uploaded privately.")) form.reset();
      }
    } else {
      const year = field(fields, "year");
      const values = { displayName: field(fields, "displayName"), college: field(fields, "college"), course: field(fields, "course"),
        description: field(fields, "description"), year: year ? Number(year) : null, mediaId: field(fields, "mediaId") || null };
      const path = current ? "/achievement/" + current.id + "/edit" : "/achievement";
      if (await run(path, json(values), "Achievement draft saved.")) {
        setEditing(undefined);
        form.reset();
      }
    }
  }
  function action(item: Media | Story, name: string, body: unknown = {}) {
    return run(`/${item.kind}/${item.id}/${name}`, json(body), "Publication status updated.");
  }
  return <div className="crm-workspace">
    <div className="neet-tabs my-3" aria-label="Content library sections">
      {(["media", "achievement"] as const).map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => { setMode(value); setEditing(undefined); setFilter(""); }}>
        {value === "media" ? "Media library" : "Student achievements"}
      </button>)}
    </div>
    {failure && <p role="alert" className="feedback" data-tone="error">{failure}</p>}
    <p role="status">{busy ? "Saving…" : notice}</p>
    <div className="crm-split">
      <section className="neet-panel" aria-labelledby="media-form-title">
        <h2 id="media-form-title">{current ? "Edit draft" : mode === "media" ? "Upload a photo" : "Create achievement draft"}</h2>
        <form key={mode + (current?.id ?? "")} className="space-y-3" onSubmit={save}>
          {mode === "media" ? <>
            {!current && <label className="field-label">Photo<input className="field" name="file" type="file" accept="image/jpeg,image/png,image/webp" required/></label>}
            <label className="field-label">Caption<input className="field" name="caption" required minLength={2} maxLength={160} defaultValue={current?.kind === "media" ? current.caption : ""}/></label>
            <label className="field-label">Category<select className="field" name="category" defaultValue={current?.kind === "media" ? current.category : undefined}>
              {categories.map(category => <option key={category}>{category}</option>)}
            </select></label>
          </> : <>
            <label className="field-label">Approved display name<input className="field" name="displayName" maxLength={120} defaultValue={current?.kind === "achievement" ? current.displayName : ""}/></label>
            <label className="field-label">Institution<input className="field" name="college" maxLength={160} defaultValue={current?.kind === "achievement" ? current.college : ""}/></label>
            <label className="field-label">Course (optional)<input className="field" name="course" maxLength={100} defaultValue={current?.kind === "achievement" ? current.course : ""}/></label>
            <label className="field-label">Admission year (optional)<input className="field" name="year" type="number" min={1900} max={2100} defaultValue={current?.kind === "achievement" ? current.year ?? "" : ""}/></label>
            <label className="field-label">Description (optional)<textarea className="field" name="description" maxLength={600} defaultValue={current?.kind === "achievement" ? current.description : ""}/></label>
            <label className="field-label">Approved photo (optional)<select className="field" name="mediaId" defaultValue={current?.kind === "achievement" ? current.mediaId ?? "" : ""}>
              <option value="">No photo</option>{pictures.map(item => <option key={item.id} value={item.id}>{item.caption}</option>)}
            </select></label>
          </>}
          <div className="action-row"><button className="button" disabled={busy}>{mode === "media" && !current ? "Upload privately" : "Save draft"}</button>
            {current && <button type="button" className="button button-outline" onClick={() => setEditing(undefined)}>Cancel edit</button>}</div>
        </form>
      </section>
      <section className="neet-panel" aria-labelledby="media-list-title">
        <h2 id="media-list-title">{mode === "media" ? "Photos" : "Achievements"}</h2>
        <label className="field-label">Search library<input className="field" type="search" value={filter} onChange={event => setFilter(event.target.value)}/></label>
        {data && !list.length && <p>No matching records.</p>}
        {list.map(item => <details className="neet-disclosure my-3" key={item.id}>
          <summary>{(item.kind === "media" ? item.caption : item.displayName) || "Untitled draft"} · {labels[item.phase]}</summary>
          {item.withdrawnAt && <p>Consent withdrawn. Renewed consent is required.</p>}
          {item.kind === "media" ? <Image unoptimized src={base + "/media/" + item.id + "/preview"} alt={item.caption} width={item.width} height={item.height} className="my-2 max-h-64 w-auto max-w-full object-contain"/>
            : <p>{[item.college, item.course, item.year].filter(Boolean).join(" · ")}</p>}
          <div className="action-row my-2">
            {item.phase !== "PUBLISHED" && item.phase !== "ARCHIVED" && <button type="button" className="button button-outline" onClick={() => setEditing(item.id)}>Edit</button>}
            {["DRAFT", "UNPUBLISHED"].includes(item.phase) && <button type="button" className="button button-outline" disabled={busy} onClick={() => void action(item, "submit")}>Submit for review</button>}
            {data?.owner && item.phase === "APPROVED" && <button type="button" className="button" disabled={busy} onClick={() => void action(item, "publish")}>Publish</button>}
            {data?.owner && item.phase === "PUBLISHED" && <button type="button" className="button button-outline" disabled={busy} onClick={() => void action(item, "unpublish")}>Unpublish</button>}
            {data?.owner && item.phase !== "ARCHIVED" && <><button type="button" className="button button-outline" disabled={busy} onClick={() => {
              if (confirm("Withdraw consent and revoke affected public access?")) void action(item, "withdraw");
            }}>Withdraw consent</button><button type="button" className="button button-outline" disabled={busy} onClick={() => {
              if (confirm("Archive this record and revoke public access?")) void action(item, "archive");
            }}>Archive</button></>}
          </div>
          {data?.owner && item.phase === "PENDING" && <form className="space-y-2" onSubmit={event => {
            event.preventDefault();
            const values = new FormData(event.currentTarget);
            void action(item, "approve", { verified: values.has("verified"), consent: { evidence: field(values, "evidence"),
              date: field(values, "date"), usage: "WEBSITE", person: field(values, "person"), guardian: values.has("guardian") } });
          }}>
            <label className="field-label">Private consent or rights reference<input className="field" name="evidence" required maxLength={180}/></label>
            <label className="field-label">Consent date<input className="field" name="date" type="date" required/></label>
            <label className="field-label">People in the content<select className="field" name="person" required defaultValue="">
              <option value="">Select one</option><option value="NONE">No identifiable people</option>
              <option value="ADULT">Verified adults only</option><option value="MINOR_OR_UNKNOWN">Minor or age unconfirmed</option>
            </select></label>
            <label className="neet-check"><input type="checkbox" name="guardian"/> Applicable parent or guardian consent recorded</label>
            <label className="neet-check"><input type="checkbox" name="verified" required/> I verified the content and permission to publish it on the website.</label>
            <button className="button" disabled={busy}>Approve for website use</button>
          </form>}
        </details>)}
      </section>
    </div>
  </div>;
}
