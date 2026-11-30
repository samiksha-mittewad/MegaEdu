"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BarChart3, Download } from "lucide-react";
import "./analytics.css";

const catalogue = {
  executive: "Executive overview", crm: "Enquiries and follow-ups", admissions: "Admissions",
  students: "Students and documents", counsellors: "Counselling operations", finance: "Cash collections",
  engagement: "Community and resources", support: "Student support", quality: "Data quality and attention",
};
type Section = keyof typeof catalogue;
type Measure = { key: string; label: string; definition: string; unit: "count" | "percent" | "paise"; snapshot: boolean; usesCycle: boolean; value: number | null; prior: number | null; change: number | null };
type Report = { data: Measure[]; distribution: { title: string; unit: Measure["unit"]; rows: { label: string; value: number }[] } | null; meta: { generatedAt: string } };

const int = new Intl.NumberFormat("en-IN");
const decimal = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const calendar = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" });
const updated = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });
const fullNumber = (value: number | null, unit: Measure["unit"], delta = false) => {
  if (value === null) return "—";
  const sign = delta && value > 0 ? "+" : "";
  if (unit === "paise") return sign + currency.format(value / 100);
  if (unit === "percent") return sign + decimal.format(value) + (delta ? " pp" : "%");
  return sign + int.format(value);
};

export function AnalyticsWorkspace() {
  const [sections, setSections] = useState<Section[]>([]);
  const [section, setSection] = useState<Section>("executive");
  const [from, setFrom] = useState(() => calendar.format(new Date(Date.now() - 29 * 86_400_000)));
  const [to, setTo] = useState(() => calendar.format(new Date()));
  const [cycle, setCycle] = useState("");
  const [query, setQuery] = useState(() => new URLSearchParams({ section, from, to }).toString());
  const [report, setReport] = useState<Report>();
  const [catalogueError, setCatalogueError] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const base = "/api/v1/admin/analytics";
  useEffect(() => {
    const controller = new AbortController();
    fetch(base + "/catalogue", { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      const body: { data: Section[] } = await response.json();
      setSections(body.data);
    }).catch(() => { if (!controller.signal.aborted) setCatalogueError(true); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    fetch(base + "/report?" + query, { signal: controller.signal }).then(async response => {
      if (response.status === 400) throw new Error("Choose a valid date range of 1 to 366 days.");
      if (!response.ok) throw new Error("The report is unavailable. Check your staff session and try again.");
      setReport(await response.json());
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Unable to load this report.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, revision]);

  const applied = new URLSearchParams(query);
  const active = applied.get("section") as Section;
  const drillDown = {
    executive: ["/admin/crm", "Open Admissions CRM"],
    crm: ["/admin/crm", "Open enquiry workflows"],
    admissions: ["/admin/crm", "Open Admissions CRM"],
    students: ["/admin/dashboard#admin-students", "Open student records"],
    counsellors: ["/admin/crm", "Open counsellor operations"],
    finance: ["/admin/commercial", "Open commercial operations"],
    engagement: ["/admin/engagement", "Open engagement workspace"],
    support: ["/admin/engagement", "Open student support"],
    quality: ["/admin/crm", "Open operational queues"],
  }[active];
  const distribution = report?.distribution;
  const maximum = distribution ? Math.max(1, ...distribution.rows.map(row => row.value)) : 1;
  return <div className="analytics-workspace">
    <section className="admin-hero">
      <div><h1>Business intelligence</h1><p>Review operational records and compare reporting periods.</p></div>
      {report && !loading && !error && <a className="button button-outline" href={base + "/export?" + query} download><Download size={16} aria-hidden="true"/> Download CSV</a>}
    </section>
    <form className="analytics-filters" onSubmit={event => {
      event.preventDefault();
      const next = new URLSearchParams({ section, from, to });
      if (cycle) next.set("cycle", cycle);
      setLoading(true);
      setError("");
      setReport(undefined);
      setQuery(next.toString());
      setRevision(value => value + 1);
    }}>
      <label>Report<select value={section} onChange={event => setSection(event.target.value as Section)}>
        {(sections.length ? sections : ["executive" as const]).map(item => <option key={item} value={item}>{catalogue[item]}</option>)}
      </select></label>
      <label>From<input type="date" required value={from} onChange={event => setFrom(event.target.value)} max={to}/></label>
      <label>Through<input type="date" required value={to} onChange={event => setTo(event.target.value)} min={from}/></label>
      <label>Admission cycle<input type="number" placeholder="All cycles" min={2000} max={2100} value={cycle} onChange={event => setCycle(event.target.value)}/></label>
      <button className="button button-primary" type="submit">
        <BarChart3 size={17} aria-hidden="true"/> Run report
      </button>
    </form>
    <p className="analytics-note">Dates use India Standard Time. The admission cycle applies only to application and confirmation measures. The comparison covers the immediately preceding period of the same length.</p>
    {catalogueError && <p role="alert">The report catalogue could not be loaded. Refresh the page to retry.</p>}
    {error && <p role="alert">{error}</p>}
    <p role="status">{loading ? "Loading report…" : report ? `Updated ${updated.format(new Date(report.meta.generatedAt))} IST` : ""}</p>
    {report && <section className="admin-summary" aria-labelledby="analytics-report-title">
      <div className="admin-section-title"><div><h2 id="analytics-report-title">{catalogue[active]}</h2><p>{applied.get("from")} to {applied.get("to")}</p></div>
        <Link href={drillDown[0]}>{drillDown[1]}</Link>
      </div>
      <div className="admin-metric-grid">
        {report.data.map(row => <article key={row.key}>
          <h3>{row.label}</h3><strong>{fullNumber(row.value, row.unit)}</strong>
          <p className="admin-metric-caption">{row.snapshot ? "Current snapshot" : row.prior === null ? "Prior comparison unavailable" : `Prior period ${fullNumber(row.prior, row.unit)} · Change ${fullNumber(row.change, row.unit, true)}`}</p>
          <p className="analytics-note">{row.definition}</p>
        </article>)}
      </div>
    </section>}
    {distribution && <section className="admin-summary" aria-labelledby="analytics-distribution">
      <h2 id="analytics-distribution">{distribution.title}</h2>
      {distribution.rows.some(row => row.value !== 0) ?
        <dl className="analytics-bars">{distribution.rows.map(row => <div key={row.label}>
          <dt>{row.label.replaceAll("_", " ").toLowerCase()}</dt>
          <dd>{fullNumber(row.value, distribution.unit)}<meter aria-hidden="true" min={0} max={maximum} value={row.value}/></dd>
        </div>)}</dl> : <p>No matching records for this period.</p>}
    </section>}
  </div>;
}
