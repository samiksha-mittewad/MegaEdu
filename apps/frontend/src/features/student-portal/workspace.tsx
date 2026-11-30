"use client";
import Link from "next/link";
import { EngagementWorkspace, ResourceBookmark } from "@/features/engagement/workspace";
import { useSearchParams } from "next/navigation";
import { CommercialWorkspace } from "@/features/commercial/workspace";
import { ArrowRight, Bell, CalendarDays, Compass, FileCheck, GraduationCap } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { CollegePlanner } from "./college-planner";
import { ProfileForm, type ProfileResponse } from "./profile";
import { displayStatus, request, safeWebsite, time, type Application, type Journey, type Meeting, type DocumentEntry, type OfficialDeadline } from "./client";

export const sectionTitles = {
  dashboard: "Overview", profile: "My profile", admissions: "Admission journey", colleges: "Explore colleges",
  shortlist: "Shortlist", choices: "Choice lists", documents: "Document vault", guidance: "Counselling",
  community: "Student community", packages: "My packages", calendar: "Calendar", notifications: "Notifications", resources: "Resources", settings: "Account settings",
} as const;
export type Section = keyof typeof sectionTitles;
const labels: Record<string, [string, string]> = {
  APPLICATION_CREATED: ["A new application has been added.", "admissions"],
  APPLICATION_UPDATED: ["An application status has changed.", "admissions"],
  APPOINTMENT_CREATED: ["A counselling appointment has been scheduled.", "calendar"],
  APPOINTMENT_UPDATED: ["A counselling appointment has changed.", "calendar"],
  ENGAGEMENT_MESSAGE: ["A new message is waiting in your communication centre.", "community?tab=messages"],
  ENGAGEMENT_ANSWER: ["Your counsellor answered your question.", "community?tab=messages"],
  ENGAGEMENT_ANNOUNCEMENT: ["There is a new educational announcement.", "community?tab=announcements"],
  ENGAGEMENT_EVENT_REMINDER: ["Your educational event is coming up.", "community?tab=events"],
  ENGAGEMENT_SUPPORT: ["Your support ticket was updated.", "community?tab=support"],
  COMMERCIAL_PLAN_UPDATED: ["Your counselling agreement was updated.", "packages"],
  COMMERCIAL_PAYMENT_CONFIRMED: ["Your payment was verified. Your receipt is ready.", "packages"],
  COMMERCIAL_REFUND_RECORDED: ["A verified refund was recorded.", "packages"],
  COUNSELLING_GUIDANCE: ["Your counsellor shared guidance.", "guidance"],
  DOCUMENT_REQUESTED: ["Your admissions team requested a document.", "documents"],
  OFFICIAL_DEADLINE: ["An official deadline is approaching.", "calendar"],
  DOCUMENT_UPDATED: ["A document review status has changed.", "documents"],
  COUNSELLOR_ASSIGNED: ["A counsellor has been assigned.", "guidance"],
};
type GuidanceEntry = {
  id: string; kind: string; title: string; body: string; priority: string; studentOwned: boolean;
  dueAt: string | null; completedAt: string | null; response: string | null; order: number[] | null;
  plan: { year: number; courses?: string; locations?: string; routes?: string } | null;
  college: { id: string; name: string; city: string; state: string; officialWebsite: string | null } | null;
};
type Notification = { id: string; kind: string; createdAt: string; readAt: string | null; deadline?: OfficialDeadline | null };

function useRecord<T>(path: string | undefined, version: number) {
  const [value, setValue] = useState<T>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!path) return;
    let active = true;
    request<T>(path).then(result => { if (active) { setValue(result); setError(""); } })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [path, version]);
  return { value, error };
}

export function NotificationLink() {
  const { value } = useRecord<{ unread: number }>("/notifications/unread", 0);
  const count = value?.unread ?? 0;
  return <Link href="/student/notifications" className="journey-bell" aria-label={count ? `Notifications, ${count} unread` : "Notifications"}><Bell size={19}/>
    {count > 0 && <span aria-hidden="true">{count > 99 ? "99+" : count}</span>}</Link>;
}

export function AdmissionWorkspace({ section, name }: { section: Section; name: string }) {
  const [version, setVersion] = useState(0);
  const refresh = () => setVersion(current => current + 1);
  const needsJourney = ["dashboard", "admissions", "documents", "guidance", "calendar"].includes(section);
  const journey = useRecord<Journey>(needsJourney ? "/journey" : undefined, version);
  const guidance = useRecord<GuidanceEntry[]>(["dashboard", "admissions", "guidance", "calendar"].includes(section) ? "/guidance/entries" : undefined, version);
  const profile = useRecord<ProfileResponse>(section === "profile" || section === "settings" ? "/profile" : undefined, version);
  useEffect(() => {
    const recheck = () => setVersion(current => current + 1);
    window.addEventListener("focus", recheck);
    return () => window.removeEventListener("focus", recheck);
  }, []);
  const data = journey.value;
  const failed = journey.error || profile.error;
  return <div className="journey-stack">
    <header className={section === "dashboard" ? "student-welcome" : "student-title"}>
      <div><p className="student-label">Student workspace</p>
        <h1>{section === "dashboard" ? `Welcome, ${data?.profile?.firstName || name.split(/\s+/)[0]}.` : sectionTitles[section]}</h1>
        {section === "dashboard" && <p>Find your next step, organise your college choices, and follow your applications in one place.</p>}</div>
    </header>
    {failed && <div role="alert" className="student-panel">{failed} <button onClick={refresh}>Retry</button></div>}
    {((needsJourney && !data) || (["profile", "settings"].includes(section) && !profile.value)) && !failed && <p role="status">Loading your workspace…</p>}
    {section === "profile" && profile.value && <ProfileForm initial={profile.value} refresh={refresh}/>}
    {guidance.error && <p role="alert">{guidance.error} <button onClick={refresh}>Retry guidance</button></p>}
    {section === "dashboard" && data && <Overview data={data} hasTasks={Boolean(guidance.value?.some(entry => entry.kind === "TASK" && !entry.completedAt))}/>}
    {section === "admissions" && data && <Applications data={data}/>}
    {section === "documents" && data && <Documents data={data} refresh={refresh} version={version}/>}
    {section === "guidance" && data && <Guidance data={data}/>}
    {["guidance", "admissions"].includes(section) && guidance.value && <SharedGuidance entries={guidance.value} refresh={refresh}/>}
    {section === "calendar" && data && <Calendar data={data} refresh={refresh} version={version} guidance={guidance.value ?? []}/>}
    {section === "notifications" && <Notifications version={version} refresh={refresh}/>}
    {(["colleges", "shortlist", "choices"] as const).map(area => section === area && <CollegePlanner key={area} section={area}/>)}
    {section === "packages" && <CommercialWorkspace role="student"/>}
    {section === "community" && <EngagementWorkspace role="student"/>}
    {section === "resources" && <ResourceLibrary/>}
    {section === "settings" && profile.value && <section className="student-panel journey-stack">
      <h2>Verified account</h2><p>{profile.value.email}</p><div className="journey-actions"><Link href="/forgot-password">Reset password</Link><Link href="/student/profile">Update profile and contact preferences</Link></div>
      <InvitationForm/>
      <p>Use the counselling form or the published contact details to request help with your account data.</p><Link href="/#contact">Contact the consultancy</Link>
    </section>}
  </div>;
}

function InvitationForm() {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function accept(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      await request("/invitation", "POST", { code: new FormData(form).get("code") });
      form.reset(); setStatus("Your consultancy enquiry is linked to this account.");
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="journey-stack" onSubmit={accept}>
    <h3>Link a consultancy enquiry</h3>
    <label>Invitation code<input name="code" required minLength={32} maxLength={32} autoComplete="off"/></label>
    <div><button className="button" disabled={busy}>Link enquiry</button></div><p role="status">{status}</p>
  </form>;
}

function Overview({ data, hasTasks }: { data: Journey; hasTasks: boolean }) {
  const needsDocument = data.documents.some(doc => !doc.replacement && ["REPLACEMENT_REQUESTED", "REJECTED"].includes(doc.status));
  const appointment = data.meetings.filter(item => item.status === "SCHEDULED" && Date.parse(item.startsAt) > Date.parse(data.asOf)).sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0];
  const actions = [
    ...(hasTasks ? [["Review your counselling tasks", "guidance"]] : []),
    ...(needsDocument ? [["Review document feedback", "documents"]] : []),
    ...(!data.profile?.onboardingCompletedAt ? [["Complete your profile", "profile"]] : []),
    ...(appointment ? [["Prepare for counselling", "calendar"]] : []),
    ...(!data.shortlist ? [["Explore verified colleges", "colleges"]] : []),
    ...(data.applications.length ? [["Review your applications", "admissions"]] : []),
    ...(!data.counsellor ? [["Ask for guidance", "guidance"]] : []),
  ];
  return <>
    <div className="journey-columns">
      <section className="student-panel journey-stack"><span className="student-icon"><Compass size={21}/></span><h2>Your next steps</h2>
        {actions.length ? <ul className="journey-link-list">{actions.slice(0, 4).map(([label, href]) => <li key={href}><Link href={`/student/${href}`}>{label}<ArrowRight size={16}/></Link></li>)}</ul>
          : <p>You’re up to date. Check your calendar and applications for new updates.</p>}
      </section>
      <section className="student-panel journey-stack"><span className="student-icon student-icon-gold"><GraduationCap size={22}/></span><h2>Admission journey</h2>
        <dl className="journey-review"><div><dt>Profile completion</dt><dd>{data.profile?.profileCompletion ?? 0}%</dd></div>
          <div><dt>Colleges shortlisted</dt><dd>{data.shortlist}</dd></div><div><dt>Tracked applications</dt><dd>{data.applications.length}</dd></div>
          <div><dt>Confirmed admissions</dt><dd>{data.applications.filter(application => application.status === "CONFIRMED").length}</dd></div></dl>
        <Link href="/student/admissions">Open admission journey</Link>
      </section>
    </div>
    <div className="journey-columns">
      <section className="student-panel journey-stack"><span className="student-icon"><CalendarDays size={21}/></span><h2>Next appointment</h2>
        <p>{appointment ? `${appointment.title} · ${time(appointment.startsAt)} IST` : "No upcoming appointment is scheduled."}</p><Link href="/student/guidance">{data.counsellor?.displayName ?? "Get counselling support"}</Link></section>
      <section className="student-panel journey-stack"><span className="student-icon"><Bell size={21}/></span><h2>Stay up to date</h2>
        <Link href="/student/notifications">View notifications</Link><Link href="/student/neet">Explore college guidance</Link>
      </section>
    </div>
  </>;
}

function Applications({ data }: { data: Journey }) {
  const [detail, setDetail] = useState<Application>();
  const [error, setError] = useState("");
  const milestones = [
    ["Profile onboarding", Boolean(data.profile?.onboardingCompletedAt)],
    ["College shortlist", data.shortlist > 0], ["Verified documents", data.documents.some(item => item.status === "VERIFIED")],
    ["Application recorded", data.applications.length > 0], ["Admission confirmed", data.applications.some(item => item.status === "CONFIRMED")],
  ] as const;
  return <>
    <section className="student-panel journey-stack"><h2>Milestones</h2><ol className="journey-link-list">{milestones.map(([label, done]) => <li key={label}><span>{label}</span><strong>{done ? "Complete" : "Pending"}</strong></li>)}</ol></section>
    <section className="student-panel journey-stack"><h2>My applications</h2>
      {data.applications.length ? data.applications.map(item => <article className="journey-record" key={item.id}>
        <div><h3>{item.college.name}</h3><p>{item.course.name} · {item.cycle} · {displayStatus(item.status)}</p></div>
        <button type="button" aria-expanded={detail?.id === item.id} onClick={() => {
          setError("");
          if (detail?.id === item.id) { setDetail(undefined); return; }
          void request<Application>("/applications/" + item.id).then(setDetail).catch(failure => setError(failure.message));
        }}>Details</button>
        {detail?.id === item.id && <p>Updated {time(detail.updatedAt)} IST{detail.confirmedAt && ` · Confirmed ${time(detail.confirmedAt)} IST`}</p>}
      </article>) : <p>No applications have been recorded for your account.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
    <section className="student-panel journey-stack"><h2>Confirmed admissions</h2>
      {data.applications.some(item => item.status === "CONFIRMED") ? <ul>{data.applications.filter(item => item.status === "CONFIRMED").map(item => <li key={item.id}>{item.college.name} · {item.course.name}</li>)}</ul> : <p>No admission has been confirmed yet.</p>}
    </section>
  </>;
}

type Requirement = { id: string; title: string; instructions: string; dueAt: string | null; documents: DocumentEntry[] };
const recordsPath = "/api/v1/records/student";
const needsReplacement = (document: DocumentEntry) => !document.replacement && ["REJECTED", "REPLACEMENT_REQUESTED"].includes(document.status);

function UploadPdf({ path, label, refresh }: { path: string; label: string; refresh: () => void }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("pdf");
    if (!(file instanceof File) || (file.type && file.type !== "application/pdf") || file.size > 8 * 1024 * 1024 || !/^[\w .()-]{1,110}\.pdf$/i.test(file.name)) {
      setStatus("Choose a PDF up to 8 MB with a simple filename."); return;
    }
    setBusy(true);
    setStatus("Uploading…");
    try {
      const response = await fetch(recordsPath + path, { method: "POST", headers: { "Content-Type": "application/pdf", "X-File-Name": file.name }, body: file });
      if (!response.ok) throw new Error(response.status === 409 ? "This item changed. Refresh to see the latest upload." : response.status === 404 ? "This upload request is no longer available." : "We couldn’t upload the PDF. Check the file and try again.");
      form.reset(); setStatus("PDF uploaded for review."); refresh();
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <form className="journey-stack" onSubmit={upload}><label>{label}<input name="pdf" type="file" required accept="application/pdf,.pdf"/></label>
    <div><button className="button" disabled={busy}>{busy ? "Uploading…" : label}</button></div>{status && <p role="status">{status}</p>}</form>;
}

function Documents({ data, refresh, version }: { data: Journey; refresh: () => void; version: number }) {
  const { value, error } = useRecord<Requirement[]>("/services/requirements", version);
  return <>
    <section className="student-panel journey-stack"><span className="student-icon"><FileCheck size={22}/></span><h2>Requested documents</h2>
      <p>Upload a PDF up to 8 MB. Share only the documents needed for your admission work.</p>
      {error && <p role="alert">{error} <button onClick={refresh}>Retry</button></p>}
      {!value && !error && <p role="status">Loading checklist…</p>}
      {value?.length === 0 && <p>Your admissions team has not requested any documents.</p>}
      {value?.map(item => {
        const current = item.documents[0];
        return <article key={item.id} className="journey-stack">
          <div><h3>{item.title}</h3><p>{item.instructions}</p>{item.dueAt && <p>Due {time(item.dueAt)} IST</p>}
            <p>{current ? displayStatus(current.status) : "Awaiting upload"}</p></div>
          {!current && <UploadPdf path={`/requirements/${item.id}/upload`} label="Upload requested PDF" refresh={refresh}/>}
          {current && needsReplacement(current) && <UploadPdf path={`/documents/${current.id}/replace`} label="Upload replacement PDF" refresh={refresh}/>}
        </article>;
      })}
    </section>
    <section className="student-panel journey-stack"><h2>Uploaded records</h2>
      <UploadPdf path="/documents" label="Upload an additional PDF" refresh={refresh}/>
      {!data.documents.length && <p>No documents have been uploaded.</p>}
      {data.documents.map(document => <article key={document.id} className="journey-record">
        <div><h3>{document.originalName}</h3><p>{document.type.name} · {document.replacement ? "Superseded" : displayStatus(document.status)}{document.replacesId ? " · Replacement" : ""}</p>{document.studentFeedback && <p>{document.studentFeedback}</p>}</div>
        <a href={`${recordsPath}/documents/${document.id}`}>Download PDF</a>
        {!document.requirementId && needsReplacement(document) && <UploadPdf path={`/documents/${document.id}/replace`} label="Upload replacement PDF" refresh={refresh}/>}
      </article>)}
    </section>
  </>;
}

function ResourceLibrary() {
  type Entry = { id: string; title: string; category: string; summary: string; sourceUrl: string };
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const { value: result, error } = useRecord<{ items: Entry[]; page: number; total: number }>(
    `/services/resources?${new URLSearchParams({ q: search, page: String(page) })}`, revision);
  return <>
    <form className="student-panel journey-stack" onSubmit={event => {
      event.preventDefault(); setSearch(String(new FormData(event.currentTarget).get("q") ?? "")); setPage(1); setRevision(current => current + 1);
    }}><label>Search approved resources<input name="q" type="search" maxLength={100} placeholder="Title, topic or category"/></label>
      <div><button className="button">Search library</button></div>
    </form>
    {error && <p role="alert">{error} <button onClick={() => setRevision(current => current + 1)}>Retry</button></p>}
    {!result && !error && <p role="status">Loading library…</p>}
    {result?.items.length === 0 && <p>No approved resources match this search.</p>}
    <div className="journey-columns">{result?.items.map(resource => <article key={resource.id} className="student-panel journey-stack">
      <p className="student-label">{resource.category}</p><h2>{resource.title}</h2><p>{resource.summary}</p>
      <a href={safeWebsite(resource.sourceUrl)} aria-label={`Read source for ${resource.title}`}>Read source</a><ResourceBookmark resourceId={resource.id}/>
    </article>)}</div>
    {result && result.total > 20 && <div className="journey-actions"><button disabled={page <= 1 || result.page !== page} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page}</span><button disabled={page * 20 >= result.total || result.page !== page} onClick={() => setPage(page + 1)}>Next</button></div>}
  </>;
}

function SharedGuidance({ entries, refresh }: { entries: GuidanceEntry[]; refresh: () => void }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function act(path: string, method: string, data: object, success: string) {
    setBusy(true);
    try { await request(path, method, data); refresh(); setStatus(success); }
    catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="student-panel journey-stack"><h2>Guidance shared with you</h2>
    {!entries.length && <p>Your counsellor has not shared a plan or guidance yet.</p>}
    {entries.map(item => <article key={item.id} className="journey-stack">
      <div><p className="student-label">{displayStatus(item.kind)}</p><h3>{item.title}</h3><p className="whitespace-pre-wrap">{item.body}</p>
        {item.plan && <p>{[item.plan.year, item.plan.courses, item.plan.locations, item.plan.routes].filter(Boolean).join(" · ")}</p>}
        {item.order && <p>Suggested choice order: {item.order.join(", ")}. <Link href="/student/choices">Review my current list</Link></p>}
        {item.dueAt && <p>Due {time(item.dueAt)} IST</p>}{item.completedAt && <p>Completed</p>}
        {item.response && <p>Your response · {displayStatus(item.response)}</p>}
        {item.kind === "TASK" && !item.studentOwned && <p>Managed by your counselling team.</p>}
        {item.college && <p>{item.college.name} · {item.college.city}, {item.college.state}</p>}
      </div>
      <div className="journey-actions">
        {item.college && <><a href={safeWebsite(item.college.officialWebsite)}>College website</a><button disabled={busy} onClick={() => void act(
          "/shortlist/" + item.college?.id, "PUT", {}, "College saved to your shortlist.",
        )}>Save to shortlist</button></>}
        {item.kind === "TASK" && item.studentOwned && !item.completedAt && <button disabled={busy} onClick={() => void act(
          "/guidance/entries/" + item.id, "PATCH", { action: "complete" }, "Task completed.",
        )}>Complete task</button>}
        {["RECOMMENDATION", "PREFERENCE_PROPOSAL"].includes(item.kind) && item.response !== "accepted" &&
          [[item.order ? "accepted" : "interested", item.order ? "Accept and apply order" : "Interested"], ["declined", "Decline"], ["discuss", "Discuss with counsellor"]].map(([action, label]) =>
          <button key={action} disabled={busy} aria-pressed={item.response === action} onClick={() => void act(
            "/guidance/entries/" + item.id, "PATCH", { action }, "Response saved.",
          )}>{label}</button>)}
      </div>
    </article>)}
    {status && <p role="status">{status}</p>}
  </section>;
}

function Guidance({ data }: { data: Journey }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    try {
      const result = await request<{ id: string; created: boolean }>("/guidance", "POST", { phone: values.get("phone"), message: values.get("message"), consent: values.has("consent") });
      setStatus(`${result.created ? "Request submitted" : "You already have an open request"}. Reference: ${result.id}`);
      form.reset();
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); }
  }
  return <>
    <section className="student-panel journey-stack"><h2>My counsellor</h2><p>{data.counsellor?.displayName ?? "A counsellor hasn’t been assigned yet."}</p>
      {data.counsellor?.specialisation && <p>{data.counsellor.specialisation}</p>}<Link href="/student/calendar">View my appointments</Link></section>
    <section className="student-panel journey-stack"><h2>Request a callback or appointment</h2><p>The consultancy will contact you to discuss availability and confirm any appointment.</p>
      <form className="journey-stack" onSubmit={submit}>
        <label>Callback number<input name="phone" type="tel" autoComplete="tel" required maxLength={16} pattern="\\+?[0-9]{10,15}"/></label>
        <label>How can we help?<textarea name="message" minLength={5} maxLength={1000} required/></label>
        <label className="journey-check"><input name="consent" required type="checkbox"/> I agree to share this request with the consultancy and receive a callback.</label>
        <div><button className="button" disabled={busy}>Send request</button></div><p role="status">{status}</p>
      </form>
    </section>
  </>;
}

function exportAgenda(events: { id: string; title: string; startsAt: string; durationMinutes?: number }[]) {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const created = stamp(new Date());
  const encode = (text: string) => text.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/[,;]/g, "\\$&");
  const calendar = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MEGAS Education//Student Agenda//EN", "CALSCALE:GREGORIAN"];
  for (const event of events) {
    const start = new Date(event.startsAt);
    calendar.push("BEGIN:VEVENT", `UID:${event.id}@megas-education`, `DTSTAMP:${created}`, `DTSTART:${stamp(start)}`);
    if (event.durationMinutes) calendar.push(`DTEND:${stamp(new Date(start.getTime() + event.durationMinutes * 60_000))}`);
    calendar.push(`SUMMARY:${encode(event.title)}`, "END:VEVENT");
  }
  calendar.push("END:VCALENDAR", "");
  const encoder = new TextEncoder();
  const folded = calendar.map(line => {
    let result = "";
    let length = 0;
    for (const character of line) {
      const bytes = encoder.encode(character).length;
      if (length + bytes > 75) {
        result += "\r\n ";
        length = 1;
      }
      result += character;
      length += bytes;
    }
    return result;
  });
  const url = URL.createObjectURL(new Blob([folded.join("\r\n")], { type: "text/calendar;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "megas-student-agenda.ics";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Calendar({ data, refresh, version, guidance }: { data: Journey; refresh: () => void; version: number; guidance: GuidanceEntry[] }) {
  const packageId = useSearchParams().get("package") ?? undefined;
  const deadlines = useRecord<OfficialDeadline[]>("/services/deadlines", version);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [month, setMonth] = useState("");
  const [slotVersion, setSlotVersion] = useState(0);
  const [replaces, setReplaces] = useState("");
  const slots = useRecord<Array<Pick<Meeting, "id" | "startsAt" | "mode" | "durationMinutes" | "counsellor">>>("/slots", slotVersion);
  async function book(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const slotId = new FormData(event.currentTarget).get("slotId");
    setBusy(true);
    try {
      await request("/appointments", "POST", { slotId, replaces: replaces || undefined, packageId });
      setStatus(replaces ? "Appointment rescheduled." : "Appointment booked.");
      setReplaces(""); refresh();
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); setSlotVersion(current => current + 1); }
  }
  async function cancel(id: string) {
    if (!confirm("Cancel this appointment?")) return;
    setBusy(true);
    try {
      await request(`/appointments/${id}/cancel`, "POST");
      setStatus("Appointment cancelled."); refresh();
    } catch (error) { setStatus((error as Error).message); }
    finally { setBusy(false); setSlotVersion(current => current + 1); }
  }
  const entries = [
    ...data.meetings.map(meeting => ({ ...meeting, kind: "meeting" as const })),
    ...guidance.flatMap(entry => entry.kind === "TASK" && entry.dueAt && !entry.completedAt
      ? [{ id: entry.id, title: entry.title, startsAt: entry.dueAt, kind: "task" as const }] : []),
    ...data.reminders.map(reminder => ({ ...reminder, kind: "reminder" as const })),
    ...(deadlines.value ?? []).map(deadline => ({ ...deadline, kind: "deadline" as const, startsAt: deadline.dueAt })),
  ].filter(entry => !month || new Date(entry.startsAt).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" }).startsWith(month))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  async function mutate(path: string, method: string, body?: unknown) {
    setBusy(true);
    try { await request(path, method, body); refresh(); setStatus(method === "POST" ? "Reminder added." : "Reminder removed."); return true; }
    catch (error) { setStatus((error as Error).message); return false; }
    finally { setBusy(false); }
  }
  const exportable = entries.filter(entry => entry.kind !== "meeting" || entry.status === "SCHEDULED");
  return <section className="student-panel journey-stack"><h2>My agenda</h2><p>Dates and times are shown in India Standard Time.</p>
    <div className="journey-actions"><label>Filter by month<input type="month" value={month} onChange={event => setMonth(event.target.value)}/></label>
      <button disabled={exportable.length === 0} onClick={() => exportAgenda(exportable)}>Export calendar</button></div>
    <section className="journey-stack"><h3>Book counselling</h3>{packageId && <p>This booking will reserve one session from your selected package.</p>}
      {slots.error && <p role="alert">{slots.error} <button onClick={() => setSlotVersion(current => current + 1)}>Retry</button></p>}
      {slots.value?.length ? <form className="journey-stack" onSubmit={book}>
        <label>Appointment<select value={replaces} onChange={event => setReplaces(event.target.value)}>
          <option value="">Book a new appointment</option>
          {data.meetings.filter(item => item.status === "SCHEDULED" && Date.parse(item.startsAt) > Date.parse(data.asOf)).map(item => <option key={item.id} value={item.id}>Reschedule {item.title} · {time(item.startsAt)}</option>)}
        </select></label>
        <label>Available time<select name="slotId" required defaultValue=""><option value="">Choose a time</option>
          {slots.value.map(slot => <option key={slot.id} value={slot.id}>{time(slot.startsAt)} IST · {displayStatus(slot.mode)} · {slot.durationMinutes} min · {slot.counsellor?.displayName}</option>)}
        </select></label>
        <div><button className="button" disabled={busy}>{replaces ? "Reschedule appointment" : "Confirm booking"}</button></div>
      </form> : slots.value && <p>No appointments have been published for your assigned counsellor. <Link href="/student/guidance">Request a callback</Link>.</p>}
    </section>
    {deadlines.error && <p role="alert">Official deadlines could not be loaded. <button onClick={refresh}>Retry</button></p>}
    {entries.length === 0 && <p>No appointments, deadlines or reminders for this view.</p>}
    {entries.map(entry => <article className="journey-record" key={`${entry.kind}-${entry.id}`}><div><h3>{entry.title}</h3>
      <p>{time(entry.startsAt)} IST · {entry.kind === "deadline" ? `Official deadline · ${entry.authority}` : entry.kind === "reminder" ? "Personal reminder" : entry.kind === "task" ? "Counselling task" : `${displayStatus(entry.mode)} · ${displayStatus(entry.status)} · ${entry.durationMinutes} min`}</p>
      {entry.kind === "task" && <Link href="/student/guidance">View counselling guidance</Link>}
      {entry.kind === "deadline" && <a href={safeWebsite(entry.sourceUrl)}>View official source</a>}
      {entry.kind === "meeting" && entry.counsellor && <p>{entry.counsellor.displayName}</p>}
      {entry.kind === "meeting" && entry.status === "SCHEDULED" && safeWebsite(entry.externalUrl) && <a href={safeWebsite(entry.externalUrl)}>Open meeting link</a>}</div>
      {entry.kind === "meeting" && entry.status === "SCHEDULED" && Date.parse(entry.startsAt) > Date.parse(data.asOf) && <button disabled={busy} onClick={() => void cancel(entry.id)}>Cancel appointment</button>}
      {entry.kind === "reminder" && <button type="button" disabled={busy} onClick={() => void mutate("/reminders/" + entry.id, "DELETE")}>Remove reminder</button>}
    </article>)}
    <form className="journey-stack" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = new FormData(form);
      void mutate("/reminders", "POST", { title: values.get("title"), startsAt: `${values.get("startsAt")}:00+05:30` }).then(saved => { if (saved) form.reset(); });
    }}>
      <h2>Add a personal reminder</h2><label>Reminder title<input name="title" maxLength={100} required/></label>
      <label>Date and time (IST)<input name="startsAt" type="datetime-local" required/></label><div><button className="button" disabled={busy}>Add reminder</button></div>
      <p role="status">{status}</p>
    </form>
  </section>;
}

function Notifications({ version, refresh }: { version: number; refresh: () => void }) {
  const { value, error } = useRecord<{ items: Notification[]; unread: number }>("/notifications", version);
  const [filter, setFilter] = useState("all");
  const [status, setStatus] = useState("");
  async function mark(id?: string) {
    try { await request(id ? "/notifications/" + id : "/notifications/read-all", id ? "PATCH" : "POST"); refresh(); }
    catch (failure) { setStatus((failure as Error).message); }
  }
  return <section className="student-panel journey-stack">
    <h2>{value ? `${value.unread} unread` : "Recent updates"}</h2>
    <div className="journey-actions"><label>Show<select value={filter} onChange={event => setFilter(event.target.value)}><option value="all">All</option><option value="unread">Unread</option><option value="read">Read</option></select></label>
      <button disabled={!value?.unread} onClick={() => void mark()}>Mark all as read</button></div>
    {(error || status) && <p role="alert">{error || status}</p>}
    {!value && !error && <p role="status">Loading notifications…</p>}
    {value && (value.items.filter(item => filter === "all" || (filter === "read" ? item.readAt !== null : item.readAt === null))).map(item => {
      const [message, area] = labels[item.kind] ?? ["Your student workspace has an update.", "dashboard"];
      return <article className="journey-record" key={item.id}><div><Link href={`/student/${area}`}>{item.deadline?.title ?? message}</Link><p>{item.deadline ? `Due ${time(item.deadline.dueAt)} IST · ${item.deadline.authority}` : `${time(item.createdAt)} IST`}</p>
        {item.deadline && <a href={safeWebsite(item.deadline.sourceUrl)}>View official source</a>}</div>
        {item.readAt ? <span>Read</span> : <button onClick={() => void mark(item.id)}>Mark as read</button>}</article>;
    })}
    {value && (value.items.length === 0 || filter === "unread" && value.unread === 0 || filter === "read" && value.items.every(item => !item.readAt)) && <p>No notifications in this view.</p>}
  </section>;
}
