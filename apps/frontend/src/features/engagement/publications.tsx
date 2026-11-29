"use client";

import Link from "next/link";
import { useState } from "react";
import { Field, Select } from "@/features/crm/common";
import { call, ist, local, readable, safeLink, value, type Group, type Publication, type Resource } from "./client";
import { Check, Data, Form, PageNav, Text, useRecords, type Run } from "./ui";

type Controls = { revision: number; run: Run; busy: boolean };
const source = (url?: string | null, label = "Open approved source") => {
  const href = safeLink(url);
  return href ? <a className="text-action" href={href}>{label}</a> : null;
};

export function AdminPublications({ revision, run, busy }: Controls) {
  const [kind, select] = useState("ANNOUNCEMENT");
  const [audience, setAudience] = useState<number>();
  const [current, setPage] = useState(1);
  const groups = useRecords<Group[]>("admin", "/communities", revision);
  const rows = useRecords<Publication[]>("admin", "/publications?page=" + current, revision);
  const targeting = (form: FormData) => ({ communityId: value(form, "community") || undefined, exam: value(form, "exam") || undefined,
    admissionYear: Number(value(form, "year")) || undefined, packageId: value(form, "package") || undefined });
  const schedule = (form: FormData, key: string) => ist(value(form, key));
  return <div className="crm-split">
    <section className="neet-panel"><h2>Schedule an announcement or event</h2>
      <label className="field-label">Publication type<select className="field" value={kind} onChange={event => { select(event.target.value); setAudience(undefined); }}>
        <option value="ANNOUNCEMENT">Announcement</option><option value="EVENT">Educational event</option></select></label>
      <Form key={kind} busy={busy} label="Schedule publication" save={form => run(() => call("admin", "/publications", "POST", {
        kind, title: value(form, "title"), body: value(form, "body"), category: value(form, "category") || undefined, sourceUrl: value(form, "source") || undefined,
        target: targeting(form), publishAt: schedule(form, "publishAt") ?? new Date().toISOString(), expiresAt: schedule(form, "expiresAt"), important: form.has("important"),
        ...(kind === "EVENT" ? { startsAt: schedule(form, "startsAt"), endsAt: schedule(form, "endsAt"), closesAt: schedule(form, "closesAt"),
          capacity: Number(value(form, "capacity")), venue: value(form, "venue") || undefined, meetingUrl: value(form, "meetingUrl") || undefined }
          : { timeSensitive: form.has("timeSensitive") }),
      }), "Publication saved.")}>
        <Field name="title" label="Title"/><Text name="body" label="Approved content"/><Field name="category" label="Category" required={false}/>
        <Field type="url" name="source" label="Official HTTPS source" required={false}/>
        <Field type="datetime-local" name="publishAt" label="Scheduled publication (IST, optional)" required={false}/>
        <Field type="datetime-local" name="expiresAt" label="Expiry (IST, optional)" required={false}/>
        <Check name="important">Pin as important</Check>
        {kind === "ANNOUNCEMENT" && <Check name="timeSensitive">This announcement contains time-sensitive admission information</Check>}
        {kind === "EVENT" && <><Field name="startsAt" type="datetime-local" label="Event starts (IST)"/><Field name="endsAt" type="datetime-local" label="Event ends (IST)"/>
          <Field name="closesAt" type="datetime-local" label="Registration closes (IST)"/><Field name="capacity" type="number" min={1} max={10000} label="Capacity"/>
          <Field name="venue" label="Approved venue (if in person)" required={false}/><Field name="meetingUrl" type="url" label="Private HTTPS meeting link" required={false}/></>}
        <fieldset className="neet-disclosure"><legend>Audience</legend><p>Leave all target fields blank for verified student profiles.</p>
          <Select name="community" label="Community (optional)" required={false} options={(groups?.value ?? []).filter(group => group.active).map(group => ({ id: group.id, name: group.name }))}/>
          <Field name="exam" label="Exam (exact profile value)" required={false}/><Field name="year" type="number" label="Admission year (optional)" min={2000} max={2100} required={false}/>
          <Field name="package" label="Commercial package ID (optional)" required={false}/>
          <button type="button" className="text-action" disabled={busy} onClick={event => {
            const form = event.currentTarget.form;
            if (form) void run(async () => setAudience((await call<{ count: number }>("admin", "/publications/audience", "POST", targeting(new FormData(form)))).count), "Audience preview updated.");
          }}>Preview eligible audience</button>{audience !== undefined && <p role="status">{audience} eligible student profiles at last preview.</p>}
        </fieldset>
      </Form>
    </section>
    <section className="neet-panel"><h2>Publication schedule</h2><Data state={rows}>{items => <>
      {!items.length && <p>No scheduled publications.</p>}
      {items.map(item => <article key={item.id} className="neet-disclosure my-3"><h3>{item.title}</h3>
        <p>{readable(item.kind)} · {item.withdrawnAt ? "Withdrawn" : `Publish ${local(item.publishAt)}`}{item.capacity ? ` · ${item._count?.registration ?? 0}/${item.capacity} registered` : ""}</p>
        {!item.withdrawnAt && <button type="button" className="text-action" disabled={busy} onClick={() => {
          if (confirm("Withdraw this publication and hide its notice?")) void run(() => call("admin", "/publications/" + item.id, "DELETE"), "Publication withdrawn.");
        }}>Withdraw publication</button>}</article>)}
      <PageNav current={current} size={25} hasNext={items.length === 25} onPage={setPage}/>
    </>}</Data></section>
  </div>;
}

export function Publications({ kind, revision, run, busy }: Controls & { kind: "ANNOUNCEMENT" | "EVENT" }) {
  const [current, setPage] = useState(1);
  const [joined, setJoined] = useState<{ id: string; meetingUrl?: string | null; venue?: string | null }>();
  const data = useRecords<Publication[]>("student", `/publications?kind=${kind}&page=${current}`, revision);
  return <section className="neet-panel"><h2>{kind === "EVENT" ? "Upcoming educational events" : "Announcements"}</h2>
    <Data state={data}>{rows => <>
      {!rows.length && <p>No current {kind === "EVENT" ? "events" : "announcements"} for your audience.</p>}
      {rows.map(item => <article className="neet-disclosure my-3" key={item.id}><h3>{item.title}</h3>
        <p>{item.important ? "Important · " : ""}{local(item.startsAt ?? item.publishAt)}</p>
        <p className="whitespace-pre-wrap break-words">{item.body}</p>{source(item.sourceUrl)}
        {kind === "EVENT" && <><p>Registration closes {local(item.closesAt)} · {item.booked ?? 0} of {item.capacity} registered.</p>
          <div className="action-row"><button type="button" className="button button-outline" disabled={busy} onClick={() => {
            if (item.registered) setJoined(undefined);
            void run(() => call("student", `/events/${item.id}/registration`, "PUT", { register: !item.registered }), item.registered ? "Registration updated." : "Registration confirmed.");
          }}>{item.registered ? "Cancel registration" : "Register for event"}</button>
          {item.registered && <button type="button" className="text-action" disabled={busy} onClick={() => void run(async () => {
            const details = await call<{ meetingUrl: string | null; venue: string | null }>("student", `/events/${item.id}/join`);
            setJoined({ id: item.id, ...details });
          }, "Event access loaded.")}>View registered access</button>}</div>
          {item.registered && joined?.id === item.id && <div>{joined.venue && <p>{joined.venue}</p>}{source(joined.meetingUrl, "Open event meeting")}</div>}
        </>}
      </article>)}
      <PageNav current={current} size={25} hasNext={rows.length === 25} onPage={setPage}/>
    </>}</Data></section>;
}

async function legacy<T>(path: string, method = "GET", payload?: unknown): Promise<T> {
  const response = await fetch("/api/v1/admin/crm/student-services/resources" + path, { method, cache: "no-store",
    headers: payload === undefined ? undefined : { "Content-Type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });
  if (!response.ok) throw new Error("Couldn’t update the approved library.");
  if (response.status === 204) return undefined as T;
  return (await response.json()).data as T;
}

export function Resources({ role, revision, run, busy }: Controls & { role: "admin" | "student" }) {
  const [adminRows, setAdminRows] = useState<Resource[]>();
  const [current, setPage] = useState(1);
  const bookmarks = useRecords<Resource[]>("student", role === "student" ? "/bookmarks?page=" + current : undefined, revision);
  const refresh = () => legacy<Resource[]>("").then(setAdminRows);
  return <section className="neet-panel">{role === "student" ? <>
    <h2>Saved educational resources</h2><Link href="/student/resources" className="text-action">Search the approved library</Link>
    <Data state={bookmarks}>{rows => <>
      {!rows.length && <p>No saved resources in this view.</p>}
      {rows.map(row => <article key={row.id} className="neet-disclosure my-3"><h3>{row.title}</h3><p>{row.category} · {row.summary}</p>
        {source(row.sourceUrl)}<button type="button" className="text-action ml-3" disabled={busy} onClick={() =>
          void run(() => call("student", "/bookmarks/" + row.id, "PUT", { save: false }), "Bookmark removed.")}>Remove bookmark</button></article>)}
      <PageNav current={current} size={25} hasNext={rows.length === 25} onPage={setPage}/>
    </>}</Data>
  </> : <>
    <h2>Educational resource management</h2><p>Resources reuse the existing approved library. URLs must point to approved educational materials.</p>
    <button className="button button-outline my-3" type="button" disabled={busy} onClick={() => void run(refresh, "Library loaded.")}>Load resource library</button>
    <Form label="Save resource" busy={busy} save={form => run(async () => {
      await legacy("", "POST", { title: value(form, "title"), category: value(form, "category"), summary: value(form, "summary"),
        sourceUrl: value(form, "source"), approved: false });
      await refresh();
    }, "Resource draft saved.")}><Field name="title" label="Resource title"/><Field name="category" label="Category"/>
      <Text name="summary" label="Summary"/><Field type="url" name="source" label="Approved HTTPS source"/></Form>
    {adminRows?.map(row => <article className="neet-disclosure my-3" key={row.id}><h3>{row.title}</h3><p>{row.approvedAt ? "Approved" : "Draft"} · {row.membersOnly ? "Students only" : "Public when approved"}</p>
      <p>{row.summary}</p>{source(row.sourceUrl)}<div className="action-row">
      <button type="button" disabled={busy} className="text-action" onClick={() => void run(async () => {
        await legacy("/" + row.id, "PATCH", { approved: !row.approvedAt }); await refresh();
      }, "Approval updated.")}>{row.approvedAt ? "Withdraw resource" : "Approve resource"}</button>
      <button type="button" disabled={busy} className="text-action" onClick={() => void run(async () => {
        await call("admin", `/resources/${row.id}/access`, "PATCH", { membersOnly: !row.membersOnly }); await refresh();
      }, "Resource access updated.")}>{row.membersOnly ? "Allow public access" : "Restrict to students"}</button></div></article>)}
  </>}</section>;
}

export function Preferences({ revision, run, busy }: Controls) {
  const data = useRecords<{ optionalEngagement: boolean }>("student", "/preferences", revision);
  return <section className="neet-panel"><h2>Notification preferences</h2><p>Essential service notices remain in your inbox. Promotional delivery is unavailable.</p>
    <Data state={data}>{item => <Form key={String(item.optionalEngagement)} label="Save preferences" busy={busy} save={form => run(() => call("student", "/preferences", "PUT", {
      optionalEngagement: form.has("optional"),
    }), "Preferences saved.")}><Check name="optional" checked={item.optionalEngagement}>Receive optional educational announcement notifications</Check></Form>}</Data>
  </section>;
}
