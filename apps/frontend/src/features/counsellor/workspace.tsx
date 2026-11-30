"use client";

import Link from "next/link";
import { CommercialWorkspace } from "@/features/commercial/workspace";
import { commercial, type Plan } from "@/features/commercial/client";
import { useEffect, useState } from "react";
import { ActionForm, Field, Pager, Resource, Select, Table, display, ist, localDate, text, useFilters, useMutation, useResource, type Mutation, type Page } from "@/features/crm/common";

const base = "/workspace";
const kinds = ["NOTE", "SESSION", "PLAN", "TASK", "RECOMMENDATION", "PREFERENCE_PROPOSAL"] as const;
const kindLabels = { NOTE: "Note", SESSION: "Session", PLAN: "Plan", TASK: "Task", RECOMMENDATION: "Recommendation", PREFERENCE_PROPOSAL: "Preference proposal" };
type Entry = { id: string; kind: typeof kinds[number]; title: string; body: string; priority: string; details: Record<string, unknown> | null;
  visible: boolean; studentOwned: boolean; dueAt: string | null; completedAt: string | null; archivedAt: string | null; response: string | null;
  createdAt: string; parentId: string | null; meeting?: { id: string; title: string; status: string; startsAt: string };
  college?: { name: string }; };
type Student = { id: string; firstName: string; lastName: string | null; city: string | null; examName: string | null; profileCompletion: number };
type Meeting = { id: string; title: string; startsAt: string; status: string; durationMinutes: number; mode: string };
type Option = { id: string; name: string };
type Case = Student & {
  state: string | null; marksPercent: number | null; portalDraft: Record<string, unknown> | null; user: { email: string; emailVerified: boolean };
  savedColleges: { college: { name: string; city: string; state: string; officialWebsite: string | null } }[];
  counsellingEntries: Entry[]; crmMeetings: Meeting[];
  applications: { id: string; status: string; cycle: number; updatedAt: string; college: Option; course: Option }[];
  documentRequirements: { id: string; title: string; instructions: string; dueAt: string | null }[];
  documents: { id: string; originalName: string; status: string; studentFeedback: string | null; replacement: { id: string } | null }[];
  choiceLists: { id: string; name: string; choices: { position: number; college: Option; course: string | null; notes: string | null }[] }[];
};
type Dashboard = { students: number; meetings: Meeting[]; tasks: (Entry & { student: Student })[];
  followUps: { id: string; title: string; dueAt: string; lead: { name: string } }[];
  responses: { id: string; title: string; response: string; updatedAt: string; student: Student }[];
  recentAssignments: { id: string; assignedAt: string; student: Student }[];
  profile: { displayName: string; specialisation: string | null } | null; asOf: string;
};
const modes = [{ id: "IN_PERSON", name: "In person" }, { id: "PHONE", name: "Phone" }, { id: "ONLINE", name: "Online" }];
const priorities = ["LOW", "NORMAL", "HIGH"].map(id => ({ id, name: display(id) }));
const fullName = (person: Student) => [person.firstName, person.lastName].filter(Boolean).join(" ");
const studentLink = (student: Student) => <Link className="text-action" href={`/counsellor/students/${student.id}`}>{fullName(student)}</Link>;
const when = (form: FormData, name: string) => text(form, name) ? ist(text(form, name)) : undefined;

export function CounsellorWorkspace({ studentId, initialView = "Overview" }: { studentId?: string; initialView?: "Overview" | "Students" | "Account" }) {
  const [revision, setRevision] = useState(0);
  const [tab, setTab] = useState(initialView as string);
  const refresh = () => setRevision(current => current + 1);
  const operation = useMutation("counsellor", refresh);
  const alerts = useResource<StaffAlerts>("counsellor", base + "/notifications", revision);
  return <section className="crm-workspace">
    <div className="crm-toolbar"><h1>{studentId ? "Student case workspace" : "Counsellor workspace"}</h1><button className="button button-outline" onClick={refresh}>Refresh</button></div>
    {operation.notice && <p role={operation.notice.error ? "alert" : "status"} className="my-3">{operation.notice.text}</p>}
    {studentId ? <StudentCase id={studentId} revision={revision} operation={operation}/> : <>
      <nav className="neet-tabs my-4" aria-label="Counsellor workspace sections">{["Overview", "Students", "Availability", "Colleges", "Resources", "Notifications", "Account"].map(name =>
        <button type="button" key={name} aria-current={tab === name ? "page" : undefined} onClick={() => setTab(name)}>{name}{name === "Notifications" && alerts.data?.unread ? ` (${alerts.data.unread})` : ""}</button>)}</nav>
      {tab === "Overview" && <Overview revision={revision} operation={operation}/>}
      {tab === "Students" && <StudentDirectory revision={revision}/>}
      {tab === "Availability" && <Availability revision={revision} operation={operation}/>}
      {tab === "Colleges" && <Library revision={revision} kind="colleges"/>}
      {tab === "Resources" && <Library revision={revision} kind="resources"/>}
      {tab === "Notifications" && <Notifications data={alerts} operation={operation}/>}
      {tab === "Account" && <Account revision={revision}/>}
    </>}
  </section>;
}

type StaffAlerts = { unread: number; items: { id: string; kind: string; createdAt: string; readAt: string | null; student: Student }[] };
const alertCopy: Record<string, string> = {
  ENGAGEMENT_MESSAGE: "New student message", ENGAGEMENT_QUESTION: "Student asked a private question",
  CASE_ASSIGNED: "Student assigned", GUIDANCE_RESPONSE: "Student responded to guidance",
  STUDENT_TASK_COMPLETED: "Student task completed", STUDENT_DOCUMENT_UPLOADED: "Document uploaded",
  CASE_APPLICATION_UPDATED: "Application status updated", CASE_APPOINTMENT_BOOKED: "Appointment booked",
  CASE_APPOINTMENT_UPDATED: "Appointment updated",
};
function Notifications({ data, operation }: { data: { data?: StaffAlerts; error?: string }; operation: Mutation }) {
  const [filter, setFilter] = useState("all");
  return <section className="neet-panel"><h2>Case notifications</h2><Resource value={data}>{alerts => <>
    <div className="action-row my-3"><label className="field-label">Show notifications<select className="field" value={filter} onChange={event => setFilter(event.target.value)}>
      <option value="all">All</option><option value="unread">Unread</option><option value="read">Read</option></select></label>
      <button disabled={operation.busy || !alerts.unread} className="button button-outline" onClick={() => void operation.send(base + "/notifications/read-all", "POST", undefined, "Notifications marked as read.")}>Mark all as read</button></div>
    <Table name="Case notifications" head={["Student", "Update", "Time (IST)", "Status"]} rows={alerts.items.filter(item => filter === "all" || (filter === "read" ? !!item.readAt : !item.readAt)).map(item => ({
      key: item.id, cells: [item.kind.startsWith("ENGAGEMENT_") ? <Link key="conversation" href="/counsellor/communications">{fullName(item.student)}</Link> : studentLink(item.student), alertCopy[item.kind] ?? display(item.kind), localDate(item.createdAt), item.readAt ? "Read" :
        <button disabled={operation.busy} className="text-action" key="read" onClick={() => void operation.send(base + "/notifications/" + item.id, "PATCH", undefined, "Notification read.")}>Mark as read</button>],
    }))}/>
  </>}</Resource></section>;
}

function Account({ revision }: { revision: number }) {
  const data = useResource<Dashboard>("counsellor", base + "/dashboard", revision);
  return <section className="neet-panel"><h2>Counsellor profile</h2><Resource value={data}>{value => <p>{value.profile?.displayName ?? "Profile unavailable"}{value.profile?.specialisation && ` · ${value.profile.specialisation}`}</p>}</Resource>
    <Link className="text-action" href="/admin/forgot-password">Reset staff password</Link></section>;
}
function Overview({ revision, operation }: { revision: number; operation: Mutation }) {
  const dashboard = useResource<Dashboard>("counsellor", base + "/dashboard", revision);
  const [filter, setFilter] = useState("open");
  return <Resource value={dashboard}>{data => {
    const day = (value: string) => new Date(value).toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
    const today = day(data.asOf);
    const tasks = data.tasks.filter(task => {
      if (filter === "completed") return !!task.completedAt;
      if (task.completedAt) return false;
      if (filter === "overdue") return !!task.dueAt && Date.parse(task.dueAt) < Date.parse(data.asOf);
      if (filter === "today") return !!task.dueAt && day(task.dueAt) === today;
      if (filter === "upcoming") return !!task.dueAt && day(task.dueAt) > today;
      if (filter === "priority") return task.priority === "HIGH";
      return true;
    });
    return <>
      <section className="student-welcome my-4"><div><h2>{data.profile ? `Welcome, ${data.profile.displayName}` : "Welcome"}</h2><p>Review your assigned cases, upcoming sessions and priorities.</p>
        <Link className="button" href="/counsellor/crm">Open assigned leads and follow-ups</Link></div></section>
      <section className="neet-panel my-4"><h2>Assigned students</h2><p><Link href="/counsellor/dashboard?view=students">View all {data.students} assigned students</Link></p>
        <h3>New assignments in the last seven days</h3>{data.recentAssignments.length ? <ul>{data.recentAssignments.map(item =>
          <li key={item.id}>{studentLink(item.student)} · {localDate(item.assignedAt)}</li>)}</ul> : <p>No recent assignments.</p>}</section>
      <div className="crm-split">
        <section className="neet-panel"><h2>Upcoming appointments</h2><Table name="Upcoming appointments" head={["Appointment", "Time (IST)", "Mode"]} rows={data.meetings.map(row => ({
          key: row.id, cells: [row.title, localDate(row.startsAt), display(row.mode)],
        }))}/></section>
        <section className="neet-panel"><h2>Follow-ups due today or overdue</h2><Table name="Lead follow-ups" head={["Lead", "Follow-up", "Due (IST)"]} rows={data.followUps.map(row => ({
          key: row.id, cells: [row.lead.name, row.title, localDate(row.dueAt)],
        }))}/></section>
      </div>
      <section className="neet-panel my-4"><h2>Recent student responses</h2><Table name="Recent responses" head={["Student", "Guidance", "Response", "Updated (IST)"]} rows={data.responses.map(row => ({
        key: row.id, cells: [studentLink(row.student), row.title, display(row.response), localDate(row.updatedAt)],
      }))}/></section>
      <section className="neet-panel my-4"><h2>Students requiring action</h2><label className="field-label">Show tasks<select className="field" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="open">Open</option><option value="priority">High priority</option><option value="today">Due today</option><option value="upcoming">Upcoming</option><option value="overdue">Overdue</option><option value="completed">Completed</option>
      </select></label><Table name="Student tasks" head={["Student", "Task", "Priority", "Due (IST)", "Action"]} rows={tasks.map(row => ({
        key: row.id, cells: [studentLink(row.student), row.title, display(row.priority), localDate(row.dueAt),
          <button key="state" className="text-action" disabled={operation.busy} onClick={() => void operation.send(`${base}/entries/${row.id}`, "PATCH", {
            action: row.completedAt ? "reopen" : "complete",
          }, "Task updated.")}>{row.completedAt ? "Reopen" : "Complete"}</button>],
      }))}/></section>
    </>;
  }}</Resource>;
}

function StudentDirectory({ revision }: { revision: number }) {
  const filters = useFilters();
  const list = useResource<Page<Student>>("counsellor", base + "/students?" + filters.params, revision);
  return <section className="neet-panel"><h2>My students</h2><label className="field-label">Search students<input type="search" className="field" maxLength={100} value={filters.q} onChange={event => filters.setQ(event.target.value)}/></label>
    <Resource value={list}>{data => <><Table name="Assigned students" head={["Student", "Location", "Exam", "Profile"]} rows={data.items.map(row => ({
      key: row.id, cells: [studentLink(row), row.city ?? "—", row.examName ?? "—", `${row.profileCompletion}%`],
    }))}/><Pager page={filters.page} go={filters.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </section>;
}
function Library({ revision, kind }: { revision: number; kind: "colleges" | "resources" }) {
  type Item = Option & { city?: string; state?: string; type?: string; officialWebsite?: string; title?: string; category?: string; sourceUrl?: string; summary?: string };
  const filters = useFilters();
  const resource = useResource<Page<Item>>("counsellor", base + "/" + kind + "?" + filters.params, revision);
  return <section className="neet-panel"><h2>{kind === "colleges" ? "Verified colleges" : "Approved resources"}</h2>
    <label className="field-label">Search {kind}<input type="search" className="field" value={filters.q} onChange={event => filters.setQ(event.target.value)} maxLength={100}/></label>
    {kind === "colleges" && <p className="field-hint">Explore verified catalogue records. <Link className="text-action" href="/medical-colleges">Browse historical medical college records</Link></p>}
    <Resource value={resource}>{data => <><ul className="space-y-3 my-4">{data.items.map(row => <li key={row.id}>
      <strong>{row.name ?? row.title}</strong><p>{row.city ? `${row.city}, ${row.state} · ${row.type}` : `${row.category} · ${row.summary}`}</p>
      <Source value={row.officialWebsite ?? row.sourceUrl}/>
    </li>)}</ul>{!data.items.length && <p>No published records match your search.</p>}
    <Pager page={filters.page} go={filters.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </section>;
}
function Source({ value }: { value?: string }) {
  const url = value && URL.canParse(value) ? new URL(value) : undefined;
  return url?.protocol === "https:" || url?.protocol === "http:" ? <a className="text-action" href={url.href}>Open source</a> : null;
}

function Availability({ revision, operation }: { revision: number; operation: Mutation }) {
  const slots = useResource<(Omit<Meeting, "title" | "status"> & { meetingId: string | null })[]>("counsellor", base + "/availability", revision);
  return <section className="neet-panel"><h2>Published booking times</h2><p className="field-hint">Publish individual slots for your assigned students. Booked slots stay in the schedule.</p>
    <ActionForm submit="Publish slot" busy={operation.busy} onSubmit={form => operation.send(base + "/availability", "POST", scheduling(form), "Slot published.")}><ScheduleFields/></ActionForm>
    <Resource value={slots}>{items => <Table name="Availability" head={["Start (IST)", "Duration", "Mode", "Status"]} rows={items.map(slot => ({
      key: slot.id, cells: [localDate(slot.startsAt), slot.durationMinutes + " min", display(slot.mode), slot.meetingId ? "Booked" :
        <button key="withdraw" className="text-action" disabled={operation.busy} onClick={() => void operation.send(`${base}/availability/${slot.id}`, "DELETE", undefined, "Slot withdrawn.")}>Withdraw slot</button>],
    }))}/>}</Resource>
  </section>;
}
function scheduling(form: FormData) {
  return { startsAt: when(form, "startsAt"), durationMinutes: Number(text(form, "duration")), mode: text(form, "mode") };
}
function ScheduleFields() {
  return <div className="form-grid"><Field name="startsAt" type="datetime-local" label="Start (IST)"/><Field name="duration" type="number" label="Duration (minutes)" value="30" min={10} max={180}/>
    <Select name="mode" label="Mode" options={modes}/></div>;
}
function CollegePicker({ revision, children }: { revision: number; children?: React.ReactNode }) {
  const [search, setSearch] = useState("");
  const rows = useResource<Page<Option>>("counsellor", base + "/colleges?q=" + encodeURIComponent(search), revision);
  return <><label className="field-label">Find a verified college<input className="field" type="search" value={search} onChange={event => setSearch(event.target.value)} maxLength={100}/></label>
    <Select name="collegeId" label="College" options={rows.data?.items ?? []}/>{children}</>;
}
function StudentCase({ id, revision, operation }: { id: string; revision: number; operation: Mutation }) {
  const value = useResource<Case>("counsellor", base + "/students/" + encodeURIComponent(id), revision);
  const [section, setSection] = useState("Overview");
  return <><Link className="text-action" href="/counsellor/dashboard">Back to counsellor workspace</Link>
    <Resource value={value}>{data => <><section className="neet-panel my-4">
      <h2>{fullName(data)}</h2><p>{data.city ?? "City pending"}{data.state ? `, ${data.state}` : ""} · Profile {data.profileCompletion}%</p>
      <div className="action-row">{data.user.emailVerified ? <a className="text-action" href={`mailto:${data.user.email}`}>{data.user.email}</a> : <p>No verified contact email.</p>}</div>
    </section>
    <nav className="neet-tabs my-4" aria-label="Student case sections">{["Overview", "Academics", "Guidance", "Choice lists", "Applications", "Documents", "Appointments", "Packages", "Activity"].map(name =>
      <button type="button" key={name} aria-current={section === name ? "page" : undefined} onClick={() => setSection(name)}>{name}</button>)}</nav>
    {section === "Overview" && <section className="neet-panel"><h2>Case summary</h2>
      <p>{data.applications.length} applications · {data.applications.filter(item => item.status === "CONFIRMED").length} confirmed admissions · {data.documentRequirements.length} active checklist requests.</p>
      {data.documents.some(doc => !doc.replacement && doc.status === "REPLACEMENT_REQUESTED") && <p>A document replacement is pending.</p>}
      {data.counsellingEntries.some(row => row.kind === "TASK" && !row.completedAt && !row.archivedAt) && <p>There are open student tasks.</p>}
      <div className="action-row my-3">{["Guidance", "Documents", "Appointments", "Applications"].map(item => <button key={item} className="button button-outline" onClick={() => setSection(item)}>Open {item.toLowerCase()}</button>)}</div>
    </section>}
    {section === "Academics" && <section className="neet-panel"><h2>Student-reported academic profile</h2><p>Use the document review workflow for verification.</p>
      <dl className="my-3">{Object.entries({ Exam: data.examName, "Marks percentage": data.marksPercent, Education: data.portalDraft?.education, Qualification: data.portalDraft?.qualification,
        Board: data.portalDraft?.board, "Passing year": data.portalDraft?.passingYear, Stream: data.portalDraft?.stream, "Exam year": data.portalDraft?.examYear, Rank: data.portalDraft?.rank,
        Courses: data.portalDraft?.courses, States: data.portalDraft?.states, Cities: data.portalDraft?.cities, "Admission year": data.portalDraft?.admissionYear }).map(([label, value]) =>
        <div key={label} className="journey-record"><dt>{label}</dt><dd>{typeof value === "string" || typeof value === "number" ? String(value) || "—" : "—"}</dd></div>)}</dl></section>}
    {section === "Guidance" && <Guidance data={data} revision={revision} operation={operation}/>}
    {section === "Choice lists" && <section className="neet-panel"><h2>College shortlist</h2>
      <Table name="Student shortlist" head={["College", "City", "State"]} rows={data.savedColleges.map(({ college }, index) => ({
        key: String(index), cells: [college.name, college.city, college.state],
      }))}/><h2 className="mt-4">Choice lists shared by this student</h2>
      {!data.choiceLists.length && <p>No lists are shared with your assignment.</p>}
      {data.choiceLists.map(list => <details key={list.id} className="neet-disclosure my-3"><summary>{list.name}</summary>
        <Table name={list.name} head={["Choice", "College", "Course", "Student notes"]} rows={list.choices.map(choice => ({ key: String(choice.position), cells: [choice.position + 1, choice.college.name, choice.course ?? "—", choice.notes ?? "—"] }))}/></details>)}</section>}
    {section === "Applications" && <Applications data={data} revision={revision} operation={operation}/>}
    {section === "Documents" && <Documents data={data} operation={operation}/>}
    {section === "Packages" && <CommercialWorkspace role="counsellor" studentId={data.id}/>}
    {section === "Appointments" && <Appointments data={data} operation={operation}/>}
    {section === "Activity" && <section className="neet-panel"><h2>Case activity</h2><Table name="Case activity" head={["Record", "Type", "Created (IST)", "State"]} rows={data.counsellingEntries.map(row => ({
      key: row.id, cells: [row.title, kindLabels[row.kind], localDate(row.createdAt), row.archivedAt ? "Archived" : row.visible ? "Shared" : "Internal"],
    }))}/></section>}
    </>}</Resource></>;
}

function Guidance({ data, revision, operation }: { data: Case; revision: number; operation: Mutation }) {
  const [kind, setKind] = useState<Entry["kind"]>("NOTE");
  const [shared, setShared] = useState(false);
  const [preview, setPreview] = useState("");
  const prefix = `${base}/students/${data.id}`;
  const plans = data.counsellingEntries.filter(entry => entry.kind === "PLAN" && !entry.archivedAt);
  function create(form: FormData) {
    const common = { title: text(form, "title"), body: text(form, "body"), visible: shared, kind };
    const details = kind === "SESSION" ? { type: text(form, "sessionType"), goals: text(form, "goals") || undefined,
      assessment: text(form, "assessment") || undefined, nextSteps: text(form, "nextSteps") || undefined,
      actualMinutes: text(form, "minutes") ? Number(text(form, "minutes")) : undefined }
      : kind === "PLAN" ? { year: Number(text(form, "year")), courses: text(form, "courses") || undefined,
        locations: text(form, "locations") || undefined, routes: text(form, "routes") || undefined }
      : { course: text(form, "course") || undefined, source: text(form, "source") || undefined };
    let item: Record<string, unknown> = common;
    if (kind === "SESSION") item = { ...common, meetingId: text(form, "meetingId") || undefined, details, dueAt: when(form, "dueAt") };
    if (kind === "PLAN") item = { ...common, details };
    if (kind === "TASK") item = { ...common, priority: text(form, "priority"), studentOwned: form.has("studentOwned"), parentId: text(form, "parentId") || undefined, dueAt: when(form, "dueAt") };
    if (kind === "RECOMMENDATION") item = { ...common, collegeId: text(form, "collegeId"), priority: text(form, "priority"), details };
    if (kind === "PREFERENCE_PROPOSAL") item = { ...common, choiceListId: text(form, "choiceListId"),
      order: text(form, "order") ? text(form, "order").split(",").map(value => Number(value.trim())) : undefined };
    return operation.send(prefix + "/entries", "POST", item, shared ? "Guidance shared." : "Internal record saved.").then(saved => {
      if (saved) { setPreview(""); setShared(false); }
      return saved;
    });
  }
  return <div className="crm-split">
    <section className="neet-panel"><h2>Record guidance</h2>
      <label className="field-label">Record type<select className="field" value={kind} onChange={event => {
        setKind(event.target.value as Entry["kind"]); setPreview(""); setShared(false);
      }}>{kinds.map(item => <option key={item} value={item}>{kindLabels[item]}</option>)}</select></label>
      <ActionForm key={kind} submit="Save record" onSubmit={create} busy={operation.busy}>
        <Field name="title" label="Title"/>
        <label className="field-label">{kind === "SESSION" ? "Shareable session summary" : "Content"}<textarea className="field" name="body" required maxLength={3000}
          value={preview} onChange={event => setPreview(event.target.value)}/></label>
        {kind === "SESSION" && <><Field name="sessionType" label="Session type"/><Select name="meetingId" label="Related appointment" required={false}
          options={data.crmMeetings.map(meeting => ({ id: meeting.id, name: meeting.title + " · " + localDate(meeting.startsAt) }))}/>
          <Field name="minutes" type="number" label="Actual duration (minutes)" min={0} max={720} required={false}/>
          <Field name="goals" label="Internal goals" required={false}/><Field name="assessment" label="Internal assessment" required={false}/><Field name="nextSteps" label="Internal next steps" required={false}/>
          <Field name="dueAt" type="datetime-local" label="Follow-up (IST)" required={false}/></>}
        {kind === "PLAN" && <><Field name="year" type="number" label="Admission year" min={2000} max={2100}/>
          <Field name="courses" label="Target courses" required={false}/><Field name="locations" label="Preferred locations" required={false}/><Field name="routes" label="Admission routes" required={false}/></>}
        {kind === "TASK" && <><Select name="parentId" required={false} label="Action plan" options={plans.map(({ id, title }) => ({ id, name: title }))}/>
          <Field name="dueAt" type="datetime-local" label="Due (IST)"/><label className="neet-check"><input type="checkbox" name="studentOwned" disabled={!shared}/> Student may complete this task</label></>}
        {kind === "RECOMMENDATION" && <><CollegePicker revision={revision}/><Field name="course" label="Suggested course" required={false}/><Field name="source" type="url" label="Source (HTTPS)" required={false}/></>}
        {(kind === "TASK" || kind === "RECOMMENDATION") && <Select name="priority" label="Priority" value="NORMAL" options={priorities}/>}
        {kind === "PREFERENCE_PROPOSAL" && <><Select name="choiceListId" label="Shared choice list" options={data.choiceLists}/>
          <Field name="order" label="Proposed order (choice numbers, comma separated)" required={false}/></>}
        <label className="neet-check"><input type="checkbox" checked={shared} onChange={event => setShared(event.target.checked)}/> Share title and content with student</label>
        {shared && <div className="neet-disclosure"><strong>Student preview</strong><p className="whitespace-pre-wrap break-words">{preview || "Content has not been entered."}</p><p>Internal session details stay private.</p></div>}
      </ActionForm>
    </section>
    <section className="neet-panel"><h2>Notes, plans and recommendations</h2>
      {!data.counsellingEntries.some(row => !row.archivedAt) && <p>No guidance has been recorded for this assignment.</p>}
      {data.counsellingEntries.filter(row => !row.archivedAt).map(row => <details className="neet-disclosure my-3" key={row.id}>
        <summary>{kindLabels[row.kind]} · {row.title}</summary>
        <p>{row.visible ? "Shared with student" : "Internal"}{row.completedAt ? " · Completed" : ""}{row.response ? ` · Student response: ${display(row.response)}` : ""}</p>
        <p className="whitespace-pre-wrap break-words">{row.body}</p>
        {row.college && <p>{row.college.name}</p>}
        {row.meeting && <p>{row.meeting.title} · {display(row.meeting.status)}</p>}
        {row.dueAt && <p>{localDate(row.dueAt)} IST</p>}
        {row.parentId && <p>Plan: {plans.find(plan => plan.id === row.parentId)?.title ?? "Archived plan"}</p>}
        {row.details && <dl>{Object.entries(row.details).filter(([key]) => key !== "original").map(([key, value]) => <div key={key}>
          <dt>{display(key)}</dt><dd className="break-words">{Array.isArray(value) ? value.join(", ") : String(value)}</dd></div>)}</dl>}
        <div className="action-row my-2">
          {(!row.visible || !row.studentOwned) && <button className="text-action" disabled={operation.busy} onClick={() => {
            if (row.visible || confirm("Share this record’s title and content with the student?")) void operation.send(base + "/entries/" + row.id, "PATCH", { action: row.visible ? "unshare" : "share" }, "Visibility updated.");
          }}>{row.visible ? "Make internal" : "Share with student"}</button>}
          {row.kind === "TASK" && <button className="text-action" disabled={operation.busy} onClick={() => void operation.send(base + "/entries/" + row.id, "PATCH", { action: row.completedAt ? "reopen" : "complete" }, "Task updated.")}>{row.completedAt ? "Reopen" : "Complete"}</button>}
          <button className="text-action" disabled={operation.busy} onClick={() => {
            if (confirm("Archive this record?")) void operation.send(base + "/entries/" + row.id, "PATCH", { action: "archive" }, "Record archived.");
          }}>Archive</button>
        </div>
      </details>)}
    </section>
  </div>;
}
function Applications({ data, revision, operation }: { data: Case; revision: number; operation: Mutation }) {
  const courses = useResource<Option[]>("counsellor", base + "/courses", revision);
  return <section className="neet-panel"><h2>Applications and admissions</h2>
    <ActionForm submit="Record application preparation" busy={operation.busy} onSubmit={form => operation.send(`${base}/students/${data.id}/applications`, "POST", {
      collegeId: text(form, "collegeId"), courseId: text(form, "courseId"), cycle: Number(text(form, "year")),
    }, "Application preparation recorded.")}><CollegePicker revision={revision}/>
      <Select name="courseId" label="Course" options={courses.data ?? []}/><Field name="year" type="number" label="Admission cycle" min={2000} max={2100}/>
    </ActionForm>
    <p className="field-hint">Preparation records are saved in the CRM. Official submissions are completed through the admission authority.</p>
    <Table name="Applications" head={["College", "Course", "Cycle", "State", "Updated"]} rows={data.applications.map(row => ({
      key: row.id, cells: [row.college.name, row.course.name, row.cycle, display(row.status), localDate(row.updatedAt)],
    }))}/>
  </section>;
}
function Documents({ data, operation }: { data: Case; operation: Mutation }) {
  const prefix = `${base}/students/${data.id}`;
  return <section className="neet-panel"><h2>Document checklist</h2>
    <ActionForm submit="Request document" busy={operation.busy} onSubmit={form => operation.send(prefix + "/requirements", "POST", {
      title: text(form, "title"), instructions: text(form, "instructions"), dueAt: when(form, "dueAt"),
    }, "Document requested.")}><Field name="title" label="Document title"/>
      <label className="field-label">Instructions for student<textarea className="field" name="instructions" required maxLength={3000}/></label>
      <Field name="dueAt" type="datetime-local" label="Due (IST)" required={false}/>
    </ActionForm>
    <Table name="Document requirements" head={["Requirement", "Instructions", "Due (IST)"]} rows={data.documentRequirements.map(row => ({
      key: row.id, cells: [row.title, row.instructions, localDate(row.dueAt)],
    }))}/>
    <h3 className="my-3">Private uploaded documents</h3>
    <Table name="Private uploads" head={["Document", "Status", "Feedback"]} rows={data.documents.map(row => ({
      key: row.id, cells: [<a key="download" className="text-action" href={`/api/v1/records/counsellor/documents/${row.id}`}>{row.originalName}</a>,
        row.replacement ? "Superseded" : display(row.status), row.replacement ? "See latest upload" : <details key="feedback"><summary>Student feedback</summary>
          <ActionForm busy={operation.busy} submit="Send feedback" onSubmit={form => operation.send(prefix + "/documents/" + row.id, "PATCH", {
            feedback: text(form, "feedback"), replace: form.has("replace"),
          }, "Feedback sent.")}><label className="field-label">Message visible to the student<textarea className="field" name="feedback" defaultValue={row.studentFeedback ?? ""} required maxLength={3000}/></label>
            {["UPLOADED", "UNDER_REVIEW", "REPLACEMENT_REQUESTED"].includes(row.status) && <label className="neet-check"><input type="checkbox" name="replace"/> Request replacement</label>}
          </ActionForm></details>],
    }))}/>
  </section>;
}
function Appointments({ data, operation }: { data: Case; operation: Mutation }) {
  const prefix = `${base}/students/${data.id}/appointments`;
  const [packages, setPackages] = useState<Plan[]>([]);
  useEffect(() => {
    let active = true;
    commercial<Plan[]>("counsellor", "/enrolments?studentId=" + encodeURIComponent(data.id))
      .then(items => { if (active) setPackages(items.filter(item => item.enrolmentStatus === "ACTIVE")); }).catch(() => {});
    return () => { active = false; };
  }, [data.id]);
  return <section className="neet-panel"><h2>Appointments and attendance</h2>
    <ActionForm submit="Schedule appointment" busy={operation.busy} onSubmit={form => operation.send(prefix, "POST", {
      ...scheduling(form), title: text(form, "title"), packageId: text(form, "package") || undefined,
    }, "Appointment scheduled.")}><Field name="title" label="Appointment title"/><ScheduleFields/>
      <Select name="package" label="Reserve a package session (optional)" required={false} options={packages.map(item => ({ id: item.id, name: item.name }))}/></ActionForm>
    {data.crmMeetings.map(row => <details className="neet-disclosure my-3" key={row.id}><summary>{row.title} · {localDate(row.startsAt)} IST · {display(row.status)}</summary>
      {row.status === "SCHEDULED" && <>
        <ActionForm submit="Reschedule appointment" busy={operation.busy} onSubmit={form => operation.send(prefix + "/" + row.id, "PATCH", {
          ...scheduling(form), title: text(form, "title"),
        }, "Appointment rescheduled.")}><Field name="title" label="Appointment title" value={row.title}/><ScheduleFields/></ActionForm>
        <div className="action-row">{["COMPLETED", "NO_SHOW", "CANCELLED"].map(status => <button key={status} className="text-action" disabled={operation.busy} onClick={() => {
          if (confirm(`Set this appointment to ${display(status)}?`)) void operation.send(prefix + "/" + row.id, "PATCH", { status }, "Appointment updated.");
        }}>{display(status)}</button>)}</div>
      </>}
    </details>)}
  </section>;
}
