"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Field, Select } from "@/features/crm/common";
import { commercial, inr, ist, paise, value, when, type Detail, type Package, type Plan, type Role } from "./client";
import { downloadReceipt } from "./receipt";

type Run = (work: () => Promise<unknown>, message: string) => Promise<void>;
type PackageRow = { id: string; slug: string; name: string; active: boolean; publicationStatus: string; commercialDraft: Package; versions: { id: string; version: number; snapshot: Package }[]; _count: { studentPlans: number } };
const statuses = ["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"];
const modes = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"].map(id => ({ id, name: id.replaceAll("_", " ") }));
const split = (text: string) => text.split("\n").map(line => line.trim()).filter(Boolean);
const display = (text: string) => text.replaceAll("_", " ").toLowerCase();

function useData<T>(role: Role, path: string | undefined, revision: number) {
  const [record, setRecord] = useState<{ key: string; data?: T; error?: string }>();
  const key = role + path + revision;
  useEffect(() => {
    let active = true;
    if (path) commercial<T>(role, path).then(data => { if (active) setRecord({ key, data }); })
      .catch((error: Error) => { if (active) setRecord({ key, error: error.message }); });
    return () => { active = false; };
  }, [key, path, role]);
  return record?.key === key ? record : undefined;
}
function Data<T>({ record, children }: { record?: { data?: T; error?: string }; children: (data: T) => ReactNode }) {
  if (record?.error) return <p role="alert">{record.error}</p>;
  if (record?.data === undefined) return <p role="status">Loading…</p>;
  return children(record.data);
}
function Form({ children, label, busy, onSubmit }: { children: ReactNode; label: string; busy: boolean; onSubmit: (data: FormData, key: string) => void }) {
  const last = useRef<{ fingerprint: string; key: string }>(null);
  return <form className="space-y-3 my-3" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const fingerprint = JSON.stringify([...data.entries()]);
    if (last.current?.fingerprint !== fingerprint) last.current = { fingerprint, key: crypto.randomUUID() };
    onSubmit(data, last.current.key);
  }}>{children}<button className="button" disabled={busy}>{label}</button></form>;
}
function Text({ name, label, initial, required = false }: { name: string; label: string; initial?: string; required?: boolean }) {
  return <label className="field-label">{label}<textarea className="field" name={name} defaultValue={initial} maxLength={5000} rows={3} required={required}/></label>;
}
function Check({ name, children, checked = false, required = false }: { name: string; children: ReactNode; checked?: boolean; required?: boolean }) {
  return <label className="neet-check"><input name={name} type="checkbox" defaultChecked={checked} required={required}/>{children}</label>;
}

export function CommercialWorkspace({ role, studentId, superAdmin = false }: { role: Role; studentId?: string; superAdmin?: boolean }) {
  const [tab, setTab] = useState(role === "admin" ? "Packages" : "Enrolments");
  const [revision, refresh] = useState(0);
  const [selected, select] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ message: string; error?: boolean }>();
  const plans = useData<Plan[]>(role, tab === "Enrolments" ? "/enrolments" + (studentId ? "?studentId=" + encodeURIComponent(studentId) : "") : undefined, revision);
  const packages = useData<PackageRow[]>("admin", role === "admin" ? "/packages" : undefined, revision);
  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true); setNotice(undefined);
    try { await work(); setNotice({ message }); refresh(current => current + 1); }
    catch (error) { setNotice({ message: (error as Error).message, error: true }); }
    finally { setBusy(false); }
  }
  return <section className="crm-workspace">
    <h1>{role === "admin" ? "Commercial operations" : role === "student" ? "My counselling packages" : "Student packages and benefits"}</h1>
    {role === "admin" && <nav className="neet-tabs my-4" aria-label="Commercial workspace">{["Packages", "Enrolments", "Revenue"].map(item =>
      <button type="button" key={item} aria-current={tab === item ? "page" : undefined} onClick={() => setTab(item)}>{item}</button>)}</nav>}
    {notice && <p className="my-3" role={notice.error ? "alert" : "status"}>{notice.message}</p>}
    {tab === "Packages" && <Data record={packages}>{rows => <PackageEditor rows={rows} run={run} busy={busy}/>}</Data>}
    {tab === "Revenue" && <Revenue revision={revision} packages={packages?.data ?? []}/>}
    {tab === "Enrolments" && <>
      {role === "admin" && <Data record={packages}>{rows => <Enrol accounts={rows} revision={revision} run={run} busy={busy} select={select}/>}</Data>}
      <div className="crm-split">
        <section className="neet-panel"><h2>Enrolments</h2><Data record={plans}>{items => items.length ? <ul className="space-y-3">{items.map(plan =>
          <li key={plan.id}><button className="text-action" onClick={() => select(plan.id)} aria-pressed={selected === plan.id}>{plan.name} · {display(plan.enrolmentStatus)}</button>
            {role === "admin" && <p>{plan.student.firstName} {plan.student.lastName}</p>}<p>Valid through {when(plan.validityEndsAt)} IST</p></li>)}</ul>
          : <p>No package enrolments yet.</p>}</Data></section>
        {selected && <PlanDetail key={selected} role={role} id={selected} revision={revision} busy={busy} run={run} superAdmin={superAdmin}/>}
      </div>
    </>}
  </section>;
}
function PackageEditor({ rows, run, busy }: { rows: PackageRow[]; run: Run; busy: boolean }) {
  const [edit, setEdit] = useState<{ key: string; data?: Package; duplicate?: boolean }>({ key: "new" });
  const data = edit.data;
  const optional = (form: FormData, key: string) => value(form, key) || undefined;
  return <div className="crm-split"><section className="neet-panel"><h2>Package catalogue</h2>
    <button className="button button-outline my-3" onClick={() => setEdit({ key: crypto.randomUUID() })}>New package</button>
    <ul className="space-y-3">{rows.map(row => <li key={row.id} className="neet-disclosure"><strong>{row.name}</strong>
      <p>{display(row.publicationStatus)} · {row._count.studentPlans} enrolments · {row.versions[0] ? `Version ${row.versions[0].version}` : "Draft"}</p>
      <div className="action-row">
        {row.active && <button className="text-action" onClick={() => setEdit({ key: row.id, data: row.commercialDraft })}>Edit draft</button>}
        <button className="text-action" onClick={() => setEdit({ key: crypto.randomUUID(), data: row.commercialDraft, duplicate: true })}>Duplicate</button>
        {row.publicationStatus === "PUBLISHED" && <Link className="text-action" href={`/counselling-packages/${row.slug}`}>Public view</Link>}
        {row.active && ["publish", ...(row.publicationStatus === "PUBLISHED" ? ["unpublish"] : []), "archive"].map(action => <button key={action} className="text-action" disabled={busy} onClick={() => {
          if (confirm(action === "publish" ? "Publish the last saved draft as a new version? Confirm the pricing, terms and services are approved." : `${action} this package?`)) {
            void run(() => commercial("admin", `/packages/${row.slug}/${action}`, "POST", { approved: true }), "Package updated.");
          }
        }}>{action}</button>)}
      </div></li>)}</ul>{!rows.length && <p>No packages have been configured.</p>}</section>
    <section className="neet-panel"><h2>Package draft</h2>{data && <details className="my-3"><summary>Preview saved copy</summary><h3>{data.name}</h3><p>{data.shortDescription}</p><p>{inr(data.pricePaise)} · {data.validityDays} days</p><p>{data.description}</p></details>}
      <Form key={edit.key} label="Save package draft" busy={busy} onSubmit={form => void run(() => commercial("admin", "/packages", "PUT", {
        name: value(form, "name"), slug: value(form, "slug"), shortDescription: value(form, "shortDescription"), description: value(form, "description"),
        category: value(form, "category"), stream: value(form, "stream"), year: optional(form, "year") ? Number(value(form, "year")) : null,
        pricePaise: paise(value(form, "price")), validityDays: Number(value(form, "validity")), sessions: form.has("unlimited") ? null : Number(value(form, "sessions")),
        benefits: split(value(form, "benefits")).map(line => {
          const [key, name, unit, quantity] = line.split("|").map(part => part.trim());
          return { key, name, unit, quantity: quantity === "unlimited" ? null : Number(quantity) };
        }),
        exclusions: value(form, "exclusions"), eligibility: value(form, "eligibility"), appointmentBenefits: value(form, "appointmentBenefits"),
        terms: value(form, "terms"), termsVersion: value(form, "termsVersion"), public: form.has("public"), order: Number(value(form, "order")),
      }), "Package draft saved.")}>
        <div className="form-grid"><Field name="name" label="Package name" value={data?.name}/><label className="field-label">URL slug<input className="field" name="slug" required readOnly={!!data && !edit.duplicate} defaultValue={edit.duplicate ? "" : data?.slug}/></label>
          <Field name="category" label="Category" value={data?.category}/><Field name="stream" label="Streams" value={data?.stream}/>
          <Field name="year" type="number" label="Admission year" required={false} value={data?.year?.toString()}/>
          <Field name="price" label="Base price (INR)" value={data ? String(data.pricePaise / 100) : undefined}/>
          <Field name="validity" type="number" label="Validity (days)" min={1} max={3650} value={data?.validityDays.toString()}/>
          <Field name="sessions" type="number" label="Session count" min={0} max={10000} value={String(data?.sessions ?? 0)}/>
          <Field name="order" type="number" label="Display order" value={String(data?.order ?? 100)}/></div>
        <Check name="unlimited" checked={data?.sessions === null}>Unlimited sessions</Check><Check name="public" checked={data?.public}>Show publicly after publishing</Check>
        <Text name="shortDescription" label="Short description" initial={data?.shortDescription} required/>
        <Text name="description" label="Detailed description" initial={data?.description} required/>
        <Text name="benefits" label="Benefits, one per line as identifier | name | unit | quantity or unlimited" initial={data?.benefits.map(item => [item.key, item.name, item.unit, item.quantity ?? "unlimited"].join(" | ")).join("\n")}/>
        <Text name="exclusions" label="Excluded services" initial={data?.exclusions}/><Text name="eligibility" label="Eligibility" initial={data?.eligibility}/>
        <Text name="appointmentBenefits" label="Appointment benefits" initial={data?.appointmentBenefits}/>
        <Field name="termsVersion" label="Terms version" value={data?.termsVersion}/><Text name="terms" label="Terms" initial={data?.terms} required/>
      </Form></section></div>;
}
function Enrol({ accounts, revision, run, busy, select }: { accounts: PackageRow[]; revision: number; run: Run; busy: boolean; select: (id: string) => void }) {
  const [q, setQ] = useState("");
  const students = useData<{ id: string; firstName: string; lastName: string | null }[]>("admin", "/students?q=" + encodeURIComponent(q), revision);
  return <details className="neet-panel my-4"><summary>Enrol a student</summary>
    <label className="field-label">Find student<input className="field" type="search" value={q} onChange={event => setQ(event.target.value)} maxLength={100}/></label>
    <Form label="Create agreement" busy={busy} onSubmit={(form, requestKey) => void run(async () => {
      const [planId, versionId] = value(form, "version").split(":");
      const fixed = value(form, "fixed"), bps = value(form, "bps");
      if (fixed && bps) throw new Error("Choose a fixed concession or a percentage concession.");
      const record = await commercial<{ id: string }>("admin", "/enrolments", "POST", {
        requestKey, planId, versionId, studentId: value(form, "studentId"), startsAt: ist(value(form, "startsAt")),
        termsAcceptance: value(form, "acceptance"), customConditions: value(form, "conditions"),
        customFeePaise: value(form, "customFee") ? paise(value(form, "customFee")) : undefined,
        discount: fixed || bps ? { fixedPaise: fixed ? paise(fixed) : undefined, basisPoints: bps ? paise(bps) : undefined, reason: value(form, "reason") } : undefined,
        taxBasisPoints: value(form, "tax") ? paise(value(form, "tax")) : 0,
        equalDueDates: split(value(form, "equalDates")).map(ist),
        instalments: split(value(form, "instalments")).map(line => { const [due, fee] = line.split("|").map(part => part.trim()); return { dueAt: ist(due ?? ""), amountPaise: paise(fee ?? "") }; }),
      });
      select(record.id);
    }, "Agreement created.")}>
      <Select name="studentId" label="Student" options={students?.data?.map(item => ({ id: item.id, name: [item.firstName, item.lastName].filter(Boolean).join(" ") })) ?? []}/>
      <Select name="version" label="Approved package version" options={accounts.filter(item => item.publicationStatus === "PUBLISHED" && item.versions.length).map(item => ({
        id: item.id + ":" + item.versions[0].id, name: `${item.versions[0].snapshot.name} · version ${item.versions[0].version} · ${inr(item.versions[0].snapshot.pricePaise)}`,
      }))}/>
      <Field name="startsAt" type="datetime-local" label="Start (IST)"/><Field name="acceptance" label="Accepted terms reference"/>
      <div className="form-grid"><Field name="customFee" label="Approved custom fee (INR)" required={false}/><Field name="fixed" label="Fixed concession (INR)" required={false}/>
        <Field name="bps" label="Percentage concession (%)" required={false}/><Field name="tax" label="Approved tax (%)" required={false}/><Field name="reason" label="Concession approval reason" required={false}/></div>
      <Text name="conditions" label="Approved custom conditions"/><Text name="equalDates" label="Equal instalments: enter one YYYY-MM-DD due date per line"/><Text name="instalments" label="Instalment lines as YYYY-MM-DD | INR amount. Leave blank for a single due amount."/>
    </Form></details>;
}

function PlanDetail({ role, id, revision, run, busy, superAdmin }: { role: Role; id: string; revision: number; run: Run; busy: boolean; superAdmin: boolean }) {
  const data = useData<Detail>(role, "/enrolments/" + id, revision);
  const path = "/enrolments/" + id;
  return <section className="neet-panel"><Data record={data}>{item => <>
    <h2>{item.package.name}</h2><p>Version {item.version} · {display(item.status)} · Valid through {when(item.validityEndsAt)} IST</p>
    {item.counsellor && <p>Counsellor: {item.counsellor}</p>}
    <p>{item.sessions.consumed} used · {item.sessions.reserved} reserved · {item.sessions.capacity === null ? "Unlimited" : `${item.sessions.capacity - item.sessions.consumed - item.sessions.reserved} available`} sessions</p>
    <details className="neet-disclosure my-3"><summary>Benefits and terms</summary>
      {item.package.benefits.map(benefit => <p key={benefit.key}>{benefit.name} · {benefit.quantity ?? "Unlimited"} {benefit.unit}</p>)}
      {item.package.appointmentBenefits && <p>{item.package.appointmentBenefits}</p>}{item.package.exclusions && <p>Excluded: {item.package.exclusions}</p>}
      <p className="whitespace-pre-wrap break-words">{item.package.terms}</p><p>Terms version {item.package.termsVersion}</p>
      {item.agreement?.customConditions && <p className="whitespace-pre-wrap">{item.agreement.customConditions}</p>}
    </details>
    {role === "student" && item.status === "ACTIVE" && <Link className="button button-outline my-3" href={`/student/calendar?package=${id}`}>Book a package session</Link>}
    {role === "counsellor" && item.status === "ACTIVE" && <p>To reserve a session, choose this package when scheduling in the student’s Appointments tab.</p>}
    {role !== "counsellor" && item.agreement && <section className="space-y-3 my-4">
      <h3>Agreement ledger</h3><dl className="grid gap-2 grid-cols-2">
        {Object.entries({ "Base fee": item.agreement.pricePaise, "Concession": item.agreement.discountPaise, "Tax": item.agreement.taxPaise,
          "Contracted": item.contracted, "Amount due": item.due, "Credits": item.credits, "Write-offs": item.writeOffs, "Collected": item.gross, "Refunded": item.refunds, "Net collections": item.net, "Outstanding": item.outstanding }).map(([label, money]) =>
          <div key={label}><dt>{label}</dt><dd><strong>{inr(money ?? 0)}</strong></dd></div>)}
      </dl>
      <p>Acceptance reference: {item.agreement.termsAcceptance}</p>
      {!!item.amendments?.length && <details><summary>Amendments</summary>{item.amendments.map(row => <p key={row.id}>{row.description} · {inr(row.addedPaise)} · {row.extraSessions} added sessions</p>)}</details>}
      <h3>Instalments</h3>
      {item.instalments?.map(row => <div key={row.id} className="neet-disclosure"><p>{when(row.dueAt)} IST · {inr(row.amountPaise)} · {inr(row.outstanding)} outstanding</p>
        {role === "admin" && row.amountPaise === row.outstanding && <details><summary>Reschedule due date</summary>
          <Form label="Save due date" busy={busy} onSubmit={form => void run(() => commercial("admin", "/instalments/" + row.id, "PATCH", {
            dueAt: ist(value(form, "dueAt")), reason: value(form, "reason"),
          }), "Due date updated.")}><Field name="dueAt" type="datetime-local" label="New due date (IST)"/><Field name="reason" label="Approval reason"/></Form>
        </details>}
      </div>)}
      <h3>Payment history</h3>
      {item.payments?.map(payment => <article className="neet-disclosure" key={payment.id}>
        <p><strong>{inr(payment.amountPaise)}</strong> · {display(payment.method)} · {display(payment.status)}</p><p>{when(payment.paidAt)} IST</p>
        {payment.providerReference && <p>Transaction reference: {payment.providerReference}</p>}
        {!!payment.refunds.length && <ul>{payment.refunds.map((refund, index) => <li key={index}>Refund {inr(refund.amountPaise)} · {when(refund.createdAt)} IST</li>)}</ul>}
        {payment.receiptNumber && <button className="text-action" disabled={busy} onClick={() => void run(() => downloadReceipt(role, payment.id), "Receipt downloaded.")}>Download receipt {payment.receiptNumber}</button>}
        {role === "admin" && payment.status === "PENDING" && <details><summary>Review submission</summary>
          <Form busy={busy} label="Confirm verified payment" onSubmit={form => void run(() => commercial("admin", "/payments/" + payment.id + "/verify", "POST", {
            evidenceChecked: form.has("verified"),
          }), "Payment verified.")}><Check name="verified" required>I checked reliable payment evidence outside the portal.</Check></Form>
          <Form busy={busy} label="Reject submission" onSubmit={form => void run(() => commercial("admin", "/payments/" + payment.id + "/reject", "POST", {
            reason: value(form, "reason"),
          }), "Submission rejected.")}><Field name="reason" label="Rejection reason"/></Form>
        </details>}
        {role === "admin" && superAdmin && payment.status === "CONFIRMED" && <details><summary>Record completed refund</summary>
          <Form busy={busy} label="Record refund" onSubmit={(form, requestKey) => void run(() => commercial("admin", "/refunds", "POST", {
            requestKey, paymentId: payment.id, amountPaise: paise(value(form, "amount")), reference: value(form, "reference"), reason: value(form, "reason"), sent: form.has("sent"),
          }), "Refund recorded.")}><Field name="amount" label="Amount (INR)"/><Field name="reference" label="Refund reference"/><Field name="reason" label="Reason"/>
            <Check name="sent" required>I confirmed the refund was already sent.</Check></Form>
        </details>}
      </article>)}
      {!item.payments?.length && <p>No payments recorded.</p>}
      {item.status !== "CANCELLED" && (item.outstanding ?? 0) > 0 && <details><summary>{role === "admin" ? "Record offline collection" : "Submit payment for verification"}</summary>
        <Form label="Submit payment details" busy={busy} onSubmit={(form, requestKey) => void run(() => commercial(role, path + "/payments", "POST", {
          requestKey, amountPaise: paise(value(form, "amount")), method: value(form, "method"), paidAt: ist(value(form, "paidAt")),
          providerReference: value(form, "reference") || undefined,
        }), "Payment submitted for review.")}>
          <Field name="amount" label="Amount (INR)"/><Select name="method" label="Payment method" options={modes}/><Field name="paidAt" type="datetime-local" label="Payment date and time (IST)"/>
          <Field name="reference" label="Transaction reference (required except cash)" required={false}/>
        </Form></details>}
    </section>}
    {role === "admin" && <>
      <details className="my-3"><summary>Enrolment status</summary><Form label="Apply state" busy={busy} onSubmit={form => void run(() => commercial("admin", path + "/status", "PATCH", { status: value(form, "status") }), "Enrolment state updated.")}>
        <Select name="status" label="State" value={item.status} options={statuses.map(id => ({ id, name: display(id) }))}/></Form></details>
      {superAdmin && <details className="my-3"><summary>Approve credit or write-off</summary><Form busy={busy} label="Record adjustment" onSubmit={(form, requestKey) => void run(() => commercial("admin", path + "/credits", "POST", {
        requestKey, kind: value(form, "kind"), amountPaise: paise(value(form, "amount")), reason: value(form, "reason"),
      }), "Adjustment recorded.")}><Select name="kind" label="Adjustment type" options={[{ id: "CREDIT", name: "Approved credit" }, { id: "WRITE_OFF", name: "Authorized write-off" }]}/>
        <Field name="amount" label="Amount (INR)"/><Text name="reason" label="Approval and reason" required/></Form></details>}
      <details className="my-3"><summary>Approved agreement amendment</summary><Form busy={busy} label="Save amendment" onSubmit={(form, requestKey) => void run(() => commercial("admin", path + "/amendments", "POST", {
        requestKey, description: value(form, "description"), extraSessions: Number(value(form, "sessions") || 0), newExpiry: ist(value(form, "expiry")),
        addedPaise: value(form, "amount") ? paise(value(form, "amount")) : 0, dueAt: ist(value(form, "dueAt")),
      }), "Agreement amended.")}><Text name="description" label="Approved change and acceptance reference" required/>
        <Field name="sessions" type="number" min={0} label="Additional sessions" required={false}/><Field name="expiry" type="datetime-local" label="Extended expiry (IST)" required={false}/>
        <Field name="amount" label="Additional agreed charge (INR)" required={false}/><Field name="dueAt" type="datetime-local" label="Charge due (IST)" required={false}/>
      </Form></details>
    </>}
    <details className="my-3"><summary>Service usage history</summary>{item.usage.length ? item.usage.map(row => <div key={row.id} className="neet-disclosure">
      <p>{row.benefitKey} · {row.quantity} · {row.reversedAt ? "reversed" : display(row.meeting?.status ?? "used")} · {when(row.createdAt)} IST</p>
      {role === "admin" && !row.reversedAt && row.meeting?.status !== "SCHEDULED" && <Form busy={busy} label="Reverse usage" onSubmit={form => void run(() => commercial("admin", "/usage/" + row.id + "/reverse", "POST", { reason: value(form, "reason") }), "Usage reversed.")}><Field name="reason" label="Reversal reason"/></Form>}
    </div>) : <p>No usage recorded.</p>}</details>
    {role !== "student" && item.status === "ACTIVE" && <details><summary>Record completed service</summary><Form busy={busy} label="Record delivery" onSubmit={(form, requestKey) => void run(() => commercial(role, path + "/usage", "POST", {
      requestKey, benefitKey: value(form, "benefit"), quantity: Number(value(form, "quantity")),
    }), "Service delivery recorded.")}><Select name="benefit" label="Benefit" options={[{ id: "session", name: "Counselling session without a booking" }, ...item.package.benefits.map(row => ({ id: row.key, name: row.name }))]}/>
      <Field name="quantity" type="number" min={1} label="Quantity" value="1"/></Form></details>}
    {role !== "admin" && <details className="my-3"><summary>Request package support or an upgrade</summary>
      <Form busy={busy} label="Send request" onSubmit={form => void run(() => commercial(role, path + "/support", "POST", { message: value(form, "message") }), "Request sent to the admissions team.")}>
        <Text name="message" label="How can we help?" required/></Form></details>}
  </>}</Data></section>;
}
function Revenue({ revision, packages }: { revision: number; packages: PackageRow[] }) {
  type Report = { gross: number; refunds: number; net: number; outstanding: number; methods: { method: string; gross: number; count: number }[] };
  const [range, setRange] = useState<string>();
  const data = useData<Report>("admin", range ? "/report?" + range : undefined, revision);
  return <section className="neet-panel"><h2>Collections report</h2><p>Verified payments by payment date and refunds by recording date. Outstanding is the current ledger balance across agreements.</p>
    <Form label="Run report" busy={false} onSubmit={form => {
      const until = new Date(value(form, "until") + "T00:00:00+05:30");
      until.setUTCDate(until.getUTCDate() + 1);
      setRange(new URLSearchParams({ from: ist(value(form, "from")) ?? "", until: until.toISOString(), ...(value(form, "packageId") ? { packageId: value(form, "packageId") } : {}) }).toString());
    }}><div className="form-grid"><Field name="from" type="date" label="From (IST)"/><Field name="until" type="date" label="Through (IST)"/></div><Select name="packageId" label="Package filter (optional)" required={false} options={packages.map(item => ({ id: item.id, name: item.name }))}/></Form>
    {range && <Data record={data}>{report => <>
      <dl className="grid gap-3 grid-cols-2">{Object.entries({ Collected: report.gross, Refunded: report.refunds, Net: report.net, Outstanding: report.outstanding }).map(([label, total]) =>
        <div key={label}><dt>{label}</dt><dd><strong>{inr(total)}</strong></dd></div>)}</dl>
      <ul className="my-3">{report.methods.map(row => <li key={row.method}>{display(row.method)} · {row.count} payments · {inr(row.gross)}</li>)}</ul>
      <a className="button button-outline" download="megas-collections-inr-paise.csv" href={"data:text/csv;charset=utf-8," + encodeURIComponent([
        "Metric,Amount (INR paise),Count", `Gross,${report.gross},`, `Refunds,${report.refunds},`, `Net,${report.net},`, `Outstanding,${report.outstanding},`,
        ...report.methods.map(row => `${modes.find(method => method.id === row.method)?.id ?? "OTHER"},${row.gross},${row.count}`),
      ].join("\r\n"))}>Download CSV</a>
    </>}</Data>}
  </section>;
}
