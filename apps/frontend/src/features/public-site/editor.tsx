"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Message, Select } from "@/features/crm/common";
import { pagePath, sections, single, type Entry, type Kind } from "./content";

type Row = { key: string; body: Entry | null; status: string };
type Option = { id: string; name: string };
const endpoint = "/api/v1/admin/content";
const fields = [
  ["title", "Page title", 150], ["summary", "Summary", 320], ["subtitle", "Subtitle or designation", 140],
  ["source", "Verified source (HTTPS)", 500], ["imageAlt", "Image alternative text", 160],
  ["seoTitle", "Search title", 70], ["seoDescription", "Search description", 170],
] as const;

async function api<T>(path: string, method = "GET", data?: unknown): Promise<T> {
  const response = await fetch(endpoint + path, { method, cache: "no-store",
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    body: data === undefined ? undefined : JSON.stringify(data) });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? (response.status === 403 || response.status === 401 ? "Administrator access is required." : "Try again after refreshing the editor."));
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function PublicationEditor() {
  const [rows, setRows] = useState<Row[]>([]);
  const [media, setMedia] = useState<Option[]>([]);
  const [courses, setCourses] = useState<Option[]>([]);
  const [stats, setStats] = useState<{ entryPoint: string | null; count: number }[]>([]);
  const [kind, setKind] = useState<Kind>("services");
  const [selected, setSelected] = useState<Entry>();
  const [query, setQuery] = useState("");
  const [preview, setPreview] = useState<Entry>();
  const [ver, revise] = useState(0);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([api<Row[]>("/"), api<Option[]>("/courses"), api<typeof stats>("/enquiries"), api<Option[]>("/library/published")])
      .then(([entries, options, counts, photos]) => { if (active) { setRows(entries); setCourses(options); setStats(counts); setMedia(photos); } })
      .catch((error: Error) => { if (active) setNotice({ text: error.message, error: true }); });
    return () => { active = false; };
  }, [ver]);
  function edit(item?: Entry) {
    setSelected(item); setPreview(undefined);
    if (item) setKind(item.kind);
    const heading = document.getElementById("editor-heading");
    heading?.focus();
  }
  async function run(work: () => Promise<unknown>, success: string) {
    setPending(true); setNotice(undefined);
    try { await work(); revise(current => current + 1); setNotice({ text: success }); }
    catch (error) { setNotice({ text: (error as Error).message, error: true }); }
    finally { setPending(false); }
  }
  function draft(form: HTMLFormElement) {
    const data = new FormData(form);
    const get = (key: string) => String(data.get(key) ?? "").trim();
    const optionals = Object.fromEntries([...fields.map(([key]) => key), "stream", "qualification", "exam", "route", "courseId", "affiliation", "recognition"]
      .flatMap(key => get(key) ? [[key, get(key)]] : []));
    return { ...optionals, mediaId: get("mediaId") || undefined, image: get("mediaId") ? undefined : selected?.image, kind, slug: get("slug"), title: get("title"), summary: get("summary"), content: get("content"), order: Number(get("order") || 100),
      durationMonths: get("durationMonths") ? Number(get("durationMonths")) : undefined,
      annualTuitionPaise: get("annualTuition") ? Math.round(Number(get("annualTuition")) * 100) : undefined,
      collegeSlugs: get("collegeSlugs") ? [...new Set(get("collegeSlugs").split(",").map(value => value.trim()).filter(Boolean))] : undefined,
    } as Entry;
  }
  function store(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = draft(event.currentTarget);
    void run(async () => { await api("/draft", "PUT", value); setSelected(value); }, "Draft saved.");
  }
  const drafts = rows.filter(row => row.key.startsWith("cms:draft:") && row.body);
  return <div className="crm-workspace">
    <h1>Website content</h1><p className="field-hint">Publish approved copy and source-backed facts. Draft changes stay private until published.</p>
    <Message notice={notice}/>
    <section className="neet-panel my-4"><h2>Website enquiries over the last 30 days</h2>
      {stats.length ? <ul>{stats.map(item => <li key={item.entryPoint ?? "previous"}>{item.entryPoint ?? "Unattributed"} · {item.count}</li>)}</ul> : <p>No website enquiries recorded for this period.</p>}
    </section>
    <div className="crm-split">
      <section className="neet-panel"><h2>Content library</h2>
        <label className="field-label">Search drafts<input className="field" type="search" value={query} onChange={event => setQuery(event.target.value)}/></label>
        <button className="button button-outline my-3" onClick={() => edit()}>New entry</button>
        <ul className="space-y-3">{drafts.filter(row => `${row.body?.title} ${row.body?.kind} ${row.body?.slug}`.toLowerCase().includes(query.toLowerCase())).map(row => {
          const item = row.body!;
          const visible = rows.find(candidate => candidate.key === `cms:live:${item.kind}:${item.slug}`)?.status === "PUBLISHED";
          const path = pagePath(item.kind, item.slug);
          return <li key={row.key} className="neet-disclosure"><strong>{item.title}</strong><p>{sections[item.kind]} · {visible ? "Published version exists" : "Draft only"}</p>
            <div className="action-row"><button className="text-action" onClick={() => edit(item)}>Edit</button>
              {visible && <Link className="text-action" href={path}>View published</Link>}
              {visible && <button disabled={pending} className="text-action" onClick={() => {
                if (confirm("Withdraw this page from the public site?")) void run(() => api(`/${item.kind}/${item.slug}/withdraw`, "POST", {}), "Publication withdrawn.");
              }}>Withdraw</button>}</div>
          </li>;
        })}</ul>
        {!drafts.length && <p>No editorial entries yet.</p>}
      </section>
      <section className="neet-panel"><h2 id="editor-heading" tabIndex={-1}>{selected ? "Edit draft" : "New draft"}</h2>
        <label className="field-label">Content type<select className="field" value={kind} disabled={!!selected} onChange={event => {
          setKind(event.target.value as Kind); setPreview(undefined);
        }}>{Object.entries(sections).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <form className="space-y-3 mt-4" key={selected ? `${selected.kind}:${selected.slug}` : kind} onSubmit={store}>
          <label className="field-label">{kind === "colleges" ? "Verified college slug" : "URL slug"}<input className="field" required name="slug" maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*"
            readOnly={!!selected || single.has(kind)} defaultValue={selected?.slug ?? (single.has(kind) ? kind : "")}/></label>
          {fields.map(([name, label, max]) => <label key={name} className="field-label">{label}<input name={name} type={name === "source" ? "url" : "text"}
            maxLength={max} required={name === "title" || name === "summary" || name === "source" && (kind === "courses" || kind === "colleges")}
            defaultValue={selected?.[name] ?? ""} className="field"/></label>)}
          <label className="field-label">Photo from Media Library<select name="mediaId" className="field" defaultValue={selected?.mediaId ?? ""}>
            <option value="">No library photo</option>
            {selected?.mediaId && !media.some(item => item.id === selected.mediaId) && <option value={selected.mediaId}>Previously selected photo is unavailable</option>}
            {media.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
          <label className="field-label">Page content<textarea className="field" required name="content" rows={9} maxLength={18000} defaultValue={selected?.content}/></label>
          {kind === "courses" && <>
            <Select name="courseId" label="Canonical CRM course" options={courses} value={selected?.courseId}/>
            {(["stream", "qualification", "exam", "route"] as const).map(name => <label className="field-label capitalize" key={name}>{name}<input name={name} className="field" maxLength={100} defaultValue={selected?.[name]}/></label>)}
            <label className="field-label">Duration in months<input type="number" name="durationMonths" min={1} max={120} className="field" defaultValue={selected?.durationMonths}/></label>
            <label className="field-label">Related verified college slugs, separated by commas<input className="field" name="collegeSlugs" defaultValue={selected?.collegeSlugs?.join(", ")}/></label>
          </>}
          {kind === "colleges" && <>{(["affiliation", "recognition", "exam", "route"] as const).map(name => <label className="field-label capitalize" key={name}>{name}<input name={name} className="field" maxLength={name === "exam" || name === "route" ? 100 : 150} defaultValue={selected?.[name]}/></label>)}
            <label className="field-label">Verified annual tuition in INR<input name="annualTuition" type="number" step="0.01" min="0.01" max="10000000" className="field"
              defaultValue={selected?.annualTuitionPaise ? selected.annualTuitionPaise / 100 : ""}/></label></>}
          <label className="field-label">Display order<input name="order" type="number" min={0} max={10000} className="field" defaultValue={selected?.order ?? 100}/></label>
          <div className="action-row"><button className="button" disabled={pending}>Save draft</button><button disabled={pending} type="button" className="button button-outline" onClick={event => {
            if (event.currentTarget.form?.reportValidity()) setPreview(draft(event.currentTarget.form));
          }}>Preview current form</button></div>
        </form>
        {preview && <article className="neet-disclosure mt-4"><h3>Private preview</h3><p><strong>{preview.title}</strong></p><p>{preview.summary}</p><p className="whitespace-pre-wrap break-words">{preview.content}</p></article>}
        {selected && <form className="space-y-3 mt-4" onSubmit={event => {
          event.preventDefault();
          const approved = new FormData(event.currentTarget).has("approved");
          if (confirm("Publish the last saved draft?")) void run(() => api(`/${selected.kind}/${selected.slug}/publish`, "POST", { approved }), "Page published.");
        }}>
          <label className="neet-check"><input name="approved" type="checkbox" required/> I confirm this copy, sources and media are approved for public release.</label>
          <button disabled={pending} className="button">Publish saved draft</button>
        </form>}
      </section>
    </div>
  </div>;
}
