"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ClipboardList, ArrowUpRight, BarChart3, CalendarDays, Download, FileCheck2, LayoutGrid, RefreshCw, Search, ShieldCheck, Users, MessageSquare, UserCheck, Globe } from "lucide-react";
import { Brand, MobileNavigation } from "../ui/navigation";
import { Logout } from "../portal-logout";
import { AdminStudentRecords } from "../student-records";
import { SiteEditor } from "./site-editor";

const icons = [Users, MessageSquare, UserCheck, CalendarDays, FileCheck2, Globe];
const attentionLabels = ["New enquiries", "Documents awaiting review"];

export function AdminWorkspace({ name, email, metrics, enquiries, neet, crm, editorial, analytics }: { editorial?: React.ReactNode; analytics?: React.ReactNode; neet?: React.ReactNode; crm?: React.ReactNode; name: string; email: string; metrics: Record<string, number>; enquiries: { id: string; name: string; exam: string | null; status: string; createdAt: string }[] }) {
  const [leadSearch, setLeadSearch] = useState("");
  const [leadStatus, setLeadStatus] = useState("");
  const matchingLeads = enquiries.filter(lead => (lead.name + " " + (lead.exam ?? "")).toLowerCase().includes(leadSearch.toLowerCase()) && (!leadStatus || lead.status === leadStatus));
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const entries = Object.entries(metrics);
  const visible = entries.filter(([label]) => label.toLowerCase().includes(query.toLowerCase()) && (filter === "all" || attentionLabels.includes(label)));
  function exportSummary() {
    const quote = (value: string) => '"' + value.replaceAll('"', '""') + '"';
    const rows = entries.map(([label, count]) => [quote(/^[=+@-]/.test(label) ? "'" + label : label), String(count)].join(","));
    const url = URL.createObjectURL(new Blob(["Metric,Count\r\n" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "megas-admin-summary.csv";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const navigation = <>
    <Link href="/admin/dashboard" aria-current={neet || crm || editorial || analytics ? undefined : "page"}><LayoutGrid size={18} aria-hidden="true"/> Overview</Link>
    <a href={neet || crm || editorial || analytics ? "/admin/dashboard#admin-students" : "#admin-students"}><Users size={18} aria-hidden="true"/> Students</a>
    <a href={neet || crm || editorial || analytics ? "/admin/dashboard#admin-summary" : "#admin-summary"}><BarChart3 size={18} aria-hidden="true"/> Summary</a>
    <a href={neet || crm || editorial || analytics ? "/admin/dashboard#admin-enquiries" : "#admin-enquiries"}><MessageSquare size={18} aria-hidden="true"/> Enquiries</a>
    <Link href="/admin/crm" aria-current={crm ? "page" : undefined}><ClipboardList size={18} aria-hidden="true"/> Admissions CRM</Link>
    <Link href="/admin/neet-predictor" aria-current={neet ? "page" : undefined}><BarChart3 size={18} aria-hidden="true"/> NEET predictor</Link>
    <Link href="/admin/analytics" aria-current={analytics ? "page" : undefined}><BarChart3 size={18} aria-hidden="true"/> Business intelligence</Link>
    <Link href="/admin/engagement">Engagement and communication</Link>
    <Link href="/admin/commercial">Commercial operations</Link>
    <Link href="/admin/content" aria-current={editorial ? "page" : undefined}><Globe size={18} aria-hidden="true"/> Website content</Link>
  </>;
  return <div className="admin-shell">
    <a className="skip-link" href="#admin-content">Skip to workspace</a>
    <aside className="admin-rail">
      <Brand/>
      <nav aria-label="Administration">{navigation}</nav>
      <div className="admin-rail-bottom"><Link href="/">Public website <ArrowUpRight size={14} aria-hidden="true"/></Link><Logout staff/></div>
    </aside>
    <main className="admin-main" id="admin-content" tabIndex={-1}>
      <header className="admin-top"><div className="flex min-w-0 items-center gap-3"><MobileNavigation title="Admin menu"><nav className="drawer-links" aria-label="Administration">{navigation}<Link href="/">Public website</Link><Logout staff/></nav></MobileNavigation><span>Administration <span aria-hidden="true">/</span> <b>{analytics ? "Business intelligence" : editorial ? "Website content" : crm ? "Admissions CRM" : neet ? "NEET predictor" : "Overview"}</b></span></div><a className="admin-avatar" href={neet || crm || editorial || analytics ? "/admin/dashboard#admin-account" : "#admin-account"} aria-label="My account">{(name || "A").slice(0, 1).toUpperCase()}</a></header>
      <div className="admin-content">{analytics ?? editorial ?? crm ?? neet ?? <>
        <section className="admin-hero">
          <div><h1>Operations overview</h1><p>Welcome, {name || "Administrator"}. Review student registrations, enquiries and counselling activity.</p></div>
          <div><div className="admin-actions"><button className="button button-outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}><RefreshCw size={16} aria-hidden="true"/>{pending ? "Refreshing…" : "Refresh overview"}</button><button className="button button-outline" onClick={exportSummary}><Download size={16} aria-hidden="true"/> Export summary</button></div><span role="status" className="sr-only">{pending ? "Updating dashboard figures…" : ""}</span></div>
        </section>
        <section id="admin-summary" className="admin-summary" aria-labelledby="summary-title">
          <div className="admin-section-title"><div><h2 id="summary-title">Operational summary</h2><p>Current totals across your platform.</p></div><label className="admin-search"><Search size={17}/><input aria-label="Search metrics" placeholder="Search metrics…" value={query} onChange={event => setQuery(event.target.value)}/></label></div>
          <div className="admin-filters" aria-label="Metric filters">{[["all", "All metrics"], ["attention", "Follow-up queues"]].map(([value, label]) => <button key={value} aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>)}</div>
          <div className="admin-metric-grid" aria-live="polite">{visible.map(([label, count]) => {
            const Icon = icons[entries.findIndex(([key]) => key === label)] ?? BarChart3;
            return <article key={label}><span className="admin-metric-icon"><Icon size={21}/></span><h3>{label}</h3><strong>{count.toLocaleString("en-IN")}</strong><span className="admin-metric-caption">{count === 0 ? "No records yet" : "Current total"}</span></article>;
          })}</div>
          {!visible.length && <div className="admin-empty"><p>No metrics match this search.</p><button onClick={() => { setQuery(""); setFilter("all"); }}>Clear filters</button></div>}
        </section>
        <section id="admin-enquiries" className="admin-leads">
          <div className="admin-section-title"><div><h2>Recent enquiries</h2><p>Search the latest 50 counselling requests.</p></div><div className="admin-lead-controls"><label className="admin-search"><Search size={17}/><input aria-label="Search enquiries" placeholder="Name or exam…" value={leadSearch} onChange={event => setLeadSearch(event.target.value)}/></label><select aria-label="Filter enquiry status" value={leadStatus} onChange={event => setLeadStatus(event.target.value)}><option value="">All statuses</option>{Array.from(new Set(enquiries.map(lead => lead.status))).sort().map(status => <option key={status}>{status}</option>)}</select></div></div>
          <div className="admin-table-wrap" tabIndex={0} role="region" aria-label="Recent enquiries table"><table><caption className="sr-only">Recent counselling enquiries</caption><thead><tr><th scope="col">Student</th><th scope="col">Entrance exam</th><th scope="col">Status</th><th scope="col">Received</th></tr></thead><tbody>{matchingLeads.map(lead => <tr key={lead.id}><td>{lead.name}</td><td>{lead.exam?.replaceAll("_", "-") ?? "Not specified"}</td><td><span className="admin-status">{lead.status.replaceAll("_", " ")}</span></td><td>{new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(lead.createdAt))}</td></tr>)}</tbody></table>{!matchingLeads.length && <p className="admin-empty">{enquiries.length ? "No enquiries match your filters." : "New counselling requests will appear here."}</p>}</div>
        </section>
        <AdminStudentRecords/>
        <SiteEditor/>
        <section id="admin-account" className="admin-account"><span className="admin-metric-icon"><ShieldCheck size={22}/></span><div><h2>Signed-in account</h2><p>{name}</p><p>{email}</p></div><Link href="/admin/forgot-password">Reset password <ArrowUpRight size={16}/></Link></section>
      </>}
      </div>
    </main>
  </div>;
}
