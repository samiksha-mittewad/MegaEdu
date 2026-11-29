"use client";

import { ArrowUpRight, Building2, Download, MapPin, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/app/ui/states";
import { useCatalogue } from "./catalogue";
import { defaults, fee, href, number, type College, type PredictionSession, type SeatOption } from "./model";
import { historicalExplanations } from "./historical";
import { CollegeActions, ClassificationBadge, Notice, PageHeading, SelectField } from "./shared";
import { SavePrediction } from "./student-account";
import { usePlan, usePredictions } from "./state";

export function Filters({ children, active, onReset }: { children: ReactNode; active: number; onReset: () => void }) {
  const drawer = useRef<HTMLDialogElement>(null);
  return <aside className="neet-filter-shell">
    <button type="button" className="button button-outline neet-mobile-filter" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><SlidersHorizontal size={16} aria-hidden="true"/>Filters{active ? ` (${active})` : ""}</button>
    <div className="neet-panel neet-filter-desktop"><header><h2>Filters</h2><button type="button" className="text-action" disabled={!active} onClick={onReset}>Reset</button></header>{children}</div>
    <dialog className="mobile-drawer neet-filter-dialog" ref={drawer} aria-label="Filters">
      <div className="drawer-top"><strong>Filters</strong><button type="button" className="icon-button" aria-label="Close filters" onClick={() => drawer.current?.close()}><X size={20} aria-hidden="true"/></button></div>
      <div className="neet-filter-fields">{children}</div>
      <div className="action-row"><button type="button" className="button" onClick={() => drawer.current?.close()}>Show results</button><button type="button" className="button button-outline" disabled={!active} onClick={onReset}>Reset</button></div>
    </dialog>
  </aside>;
}

export function PageControls({ count, page, onPage, size = 6 }: { count: number; page: number; onPage: (value: number) => void; size?: number }) {
  const pages = Math.ceil(count / size);
  if (pages <= 1) return null;
  return <nav className="neet-pagination" aria-label="Pagination"><button className="button button-outline" type="button" disabled={page === 1} onClick={() => onPage(page - 1)}>Previous</button><span>Page {page} of {pages}</span><button type="button" className="button button-outline" disabled={page === pages} onClick={() => onPage(page + 1)}>Next</button></nav>;
}

const historicalClassifications = ["Within published closing rank", "Above published closing rank", "Insufficient Data"] as const;
const classificationOrder: readonly string[] = historicalClassifications;

const filterTitles = { state: "State", city: "City", ownership: "Ownership", course: "Course", authority: "Authority", quota: "Quota", category: "Seat category", round: "Round", classification: "Classification" } as const;
type FilterKey = keyof typeof filterTitles;
type Row = { option: SeatOption; college: College };
function getField({ option, college }: Row, key: FilterKey) {
  return key === "state" || key === "city" || key === "ownership" ? college[key] : option[key];
}

function Rank({ value }: { value: number | null }) {
  return <>{value === null ? "Not available" : number(value)}</>;
}

function Card({ row: { option, college }, student, session }: { row: Row; student?: boolean; session?: PredictionSession }) {
  const { catalogue } = useCatalogue();
  const match = session?.historicalMatches?.[option.id];
  const classification = match?.classification ?? option.classification;
  const history = match?.records ?? catalogue.cutoffs.filter(cutoff => cutoff.optionId === option.id);
  return <article className="neet-card">
    <div className="neet-card-top"><span className="neet-college-icon"><Building2 size={22} aria-hidden="true"/></span><div><p className="field-hint">College · {college.ownership}</p><h3>{college.name}</h3><p className="neet-location"><MapPin size={15} aria-hidden="true"/>{college.city}, {college.state}</p></div>{session && <ClassificationBadge value={classification}/>}</div>
    <dl className="neet-card-data">
      <div><dt>Course</dt><dd>{option.course}</dd></div><div><dt>Counselling</dt><dd>{option.authority}</dd></div>
      <div><dt>Annual tuition</dt><dd>{fee(option.tuitionPaise)}</dd></div><div><dt>Intake</dt><dd>{option.intake ?? "Not available"}</dd></div>
      {session && <><div><dt>Your AIR</dt><dd>{number(Number(session.input.air))}</dd></div><div><dt>Published closing AIR</dt><dd><Rank value={match ? match.referenceClosingAir : option.estimatedClosingRank}/></dd></div></>}
    </dl>
    <p className="field-hint">{option.quota} quota · {option.category} · {option.round}</p>
    {session && <p className="neet-classification-copy">{match?.explanation ?? historicalExplanations[classification]}</p>}
    <details className="neet-disclosure"><summary>Historical closing ranks</summary>{history.length ? <ul className="neet-inline-list">{history.map(row => <li key={row.id}>{row.year}: {number(row.close)} ({row.rankType}) {row.verified && <a className="underline" href={row.source}>Source</a>}</li>)}</ul> : <p className="field-hint">Comparable examples are not available.</p>}</details>
    <CollegeActions id={college.id} student={student}/>
    {session && <Link className="text-action" href="/#contact">Get counselling <ArrowUpRight size={15} aria-hidden="true"/></Link>}
  </article>;
}

export function Browser({ student, session, saved }: { student?: boolean; session?: PredictionSession; saved?: boolean }) {
  const { catalogue, findCollege } = useCatalogue();
  const shortlist = usePlan("saved");
  const [filters, setFilters] = useState<Partial<Record<FilterKey | "query" | "budget", string>>>({});
  const [sort, setSort] = useState(session ? "classification" : "name");
  const [page, setPage] = useState(1);
  const [compact, setCompact] = useState(false);
  const rows = catalogue.options.filter(option => (!session || session.optionIds.includes(option.id)) && (!saved || shortlist.ids.includes(option.collegeId))).flatMap(option => { const college = findCollege(option.collegeId); return college ? [{ option, college }] : []; });
  const classificationFor = (row: Row) => session?.historicalMatches?.[row.option.id]?.classification ?? row.option.classification;
  const rankFor = (row: Row) => session?.historicalMatches?.[row.option.id]?.referenceClosingAir ?? row.option.estimatedClosingRank;
  const fieldFor = (row: Row, key: FilterKey) => key === "classification" ? classificationFor(row) : getField(row, key);
  const enabled = Object.keys(filterTitles).filter(key => session || key !== "classification") as FilterKey[];
  function change(key: FilterKey | "query" | "budget", value: string) { setFilters(previous => ({ ...previous, [key]: value })); setPage(1); }
  function reset() { setFilters({}); setPage(1); }
  const active = Object.entries(filters).filter(([, value]) => Boolean(value)) as [FilterKey | "query" | "budget", string][];
  const matching = rows.filter(row =>
    (!filters.query || `${row.college.name} ${row.college.city}`.toLowerCase().includes(filters.query.trim().toLowerCase()))
    && (!filters.budget || (row.option.tuitionPaise !== null && row.option.tuitionPaise <= Number(filters.budget) * 100))
    && enabled.every(key => !filters[key] || fieldFor(row, key) === filters[key])
  ).sort((a, b) => {
    if (sort === "classification") return classificationOrder.indexOf(classificationFor(a)) - classificationOrder.indexOf(classificationFor(b));
    if (sort === "fee") return (a.option.tuitionPaise ?? Infinity) - (b.option.tuitionPaise ?? Infinity);
    if (sort === "rank") return (rankFor(a) ?? Infinity) - (rankFor(b) ?? Infinity);
    return a.college.name.localeCompare(b.college.name);
  });
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(matching.length / 6)));
  const visible = matching.slice((visiblePage - 1) * 6, visiblePage * 6);
  return <div className="neet-browse">
    <Filters active={active.length} onReset={reset}>
      <div className="neet-filter-fields">
        <label className="field-label">College name<input className="field" type="search" value={filters.query ?? ""} onChange={event => change("query", event.target.value)} placeholder="Search colleges"/></label>
        {enabled.map(key => <SelectField key={key} label={filterTitles[key]} value={filters[key] ?? ""} values={Array.from(new Set(rows.map(row => fieldFor(row, key)))).sort()} onChange={value => change(key, value)}/>)}
        <label className="field-label">Maximum annual tuition (INR)<input className="field" type="number" min={0} value={filters.budget ?? ""} onChange={event => change("budget", event.target.value)}/></label>
      </div>
    </Filters>
    <div className="neet-results-list">
      <div className="neet-toolbar"><p role="status"><strong>{matching.length}</strong> of {rows.length} seat options</p>
        <div className="action-row"><label className="field-label neet-sort">Sort by<select className="field" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>{session && <option value="classification">Classification</option>}<option value="rank">Published closing AIR</option><option value="fee">Annual tuition</option><option value="name">College name</option></select></label>
        <button type="button" className="button button-outline" aria-pressed={compact} onClick={() => setCompact(!compact)}>{compact ? "Card view" : "Compact view"}</button></div>
      </div>
      {!!active.length && <div className="neet-chips" aria-label="Active filters">{active.map(([key, value]) => <button key={key} type="button" onClick={() => change(key, "")} aria-label={`Remove ${key} filter ${value}`}>{value} <X size={14} aria-hidden="true"/></button>)}</div>}
      {visible.length === 0 ? <EmptyState title="No matching options">Change your filters or try a different set of preferences.</EmptyState>
        : compact ? <div className="neet-table-wrap" role="region" aria-label="College options" tabIndex={0}><table className="neet-table"><thead><tr>{["College", "Course", "Quota", "Annual tuition", "Closing AIR"].map(item => <th scope="col" key={item}>{item}</th>)}</tr></thead><tbody>{visible.map(({ college, option }) => <tr key={option.id}><th scope="row"><Link href={href("colleges", student) + "/" + college.id}>{college.name}</Link></th><td>{option.course}</td><td>{option.quota}</td><td>{fee(option.tuitionPaise)}</td><td><Rank value={rankFor({ college, option })}/></td></tr>)}</tbody></table></div>
        : <div className="neet-card-stack">{visible.map(row => <Card key={row.option.id} row={row} student={student} session={session}/>)}</div>}
      <PageControls count={matching.length} page={visiblePage} onPage={setPage}/>
    </div>
  </div>;
}

export function ReportButton({ session }: { session: PredictionSession }) {
  const { catalogue } = useCatalogue();
  const list = usePlan("saved");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return <><button className="button button-outline" type="button" disabled={busy || !session.optionIds.length || catalogue.version !== session.dataset} onClick={async () => {
    setBusy(true); setStatus("");
    try { const { demoReportService } = await import("./reports"); await demoReportService.download(session, list.ids, catalogue); setStatus("Report downloaded."); }
    catch { setStatus("Report could not be prepared. Please retry."); }
    finally { setBusy(false); }
  }}><Download size={16} aria-hidden="true"/>{busy ? "Preparing PDF…" : "Download report"}</button>{status && <span className="field-hint" role="status">{status}</span>}</>;
}

export function Results({ student }: { student?: boolean }) {
  const { catalogue, findOption } = useCatalogue();
  const sessions = usePredictions();
  const session = sessions.active;
  if (!session || session.dataset !== catalogue.version) return <><PageHeading title="Your prediction results"/><EmptyState title="Start a prediction first">Results remain in memory while you navigate this tab. <Link className="text-action" href={href("predictor", student) + "#prediction-form"}>Go to the predictor</Link></EmptyState></>;
  const { input } = session;
  return <>
    <PageHeading title="Explore your college options." description={`AIR ${number(Number(input.air))} · NEET ${input.year} · ${input.course} · ${input.authority}`}/>
    <Notice/>
    {session.limitation && <p className="feedback mt-4" role="status">{session.limitation}</p>}
    {session.total !== undefined && session.total > session.optionIds.length && <p className="field-hint mt-3">Showing the first {session.optionIds.length} of {session.total} matching seat options.</p>}
    <div className="neet-results-actions"><p>{[input.quota || "Any quota", input.round || "Any round", input.states.join(", "), input.ownership.join(", "), input.location, input.budget ? `${fee(Number(input.budget) * 100)} annual tuition cap` : ""].filter(Boolean).join(" · ")}</p><div className="action-row">
      <Link className="button button-outline" onClick={() => sessions.setDraft(input)} href={href("predictor", student) + "#prediction-form"}>Edit preferences</Link>
      <Link className="button button-outline" onClick={() => sessions.setDraft(defaults)} href={href("predictor", student) + "#prediction-form"}>Start new prediction</Link>
      <ReportButton session={session}/>
    </div></div>
    {student && <SavePrediction session={session}/>}
    <div className="neet-summary">{historicalClassifications.map(value => <div key={value}><ClassificationBadge value={value}/><strong>{session.optionIds.filter(id => (session.historicalMatches?.[id]?.classification ?? findOption(id)?.classification) === value).length}</strong></div>)}</div>
    <Browser key={session.id} student={student} session={session}/>
  </>;
}
