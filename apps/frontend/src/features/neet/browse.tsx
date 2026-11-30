"use client";

import { Building2, MapPin, SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { EmptyState } from "@/app/ui/states";
import { useCatalogue } from "./catalogue";
import { fee, href, number, type College, type SeatOption } from "./model";
import { CollegeActions, SelectField } from "./shared";
import { usePlan } from "./state";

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

const filterTitles = { state: "State", city: "City", ownership: "Ownership", course: "Course", authority: "Authority", quota: "Quota", category: "Seat category", round: "Round" } as const;
type FilterKey = keyof typeof filterTitles;
type Row = { option: SeatOption; college: College };
function getField({ option, college }: Row, key: FilterKey) {
  return key === "state" || key === "city" || key === "ownership" ? college[key] : option[key];
}

function Card({ row: { option, college }, student }: { row: Row; student?: boolean }) {
  const { catalogue } = useCatalogue();
  const history = catalogue.cutoffs.filter(cutoff => cutoff.optionId === option.id);
  return <article className="neet-card">
    <div className="neet-card-top"><span className="neet-college-icon"><Building2 size={22} aria-hidden="true"/></span><div><p className="field-hint">College · {college.ownership}</p><h3>{college.name}</h3><p className="neet-location"><MapPin size={15} aria-hidden="true"/>{college.city}, {college.state}</p></div></div>
    <dl className="neet-card-data">
      <div><dt>Course</dt><dd>{option.course}</dd></div><div><dt>Counselling</dt><dd>{option.authority}</dd></div>
      <div><dt>Annual tuition</dt><dd>{fee(option.tuitionPaise)}</dd></div><div><dt>Intake</dt><dd>{option.intake ?? "Not available"}</dd></div>
    </dl>
    <p className="field-hint">{option.quota} quota · {option.category} · {option.round}</p>
    <details className="neet-disclosure"><summary>Historical closing ranks</summary>{history.length ? <ul className="neet-inline-list">{history.map(row => <li key={row.id}>{row.year}: {number(row.close)} ({row.rankType}) {row.verified && <a className="underline" href={row.source}>Source</a>}</li>)}</ul> : <p className="field-hint">Comparable examples are not available.</p>}</details>
    <CollegeActions id={college.id} student={student}/>
  </article>;
}

export function Browser({ student, saved }: { student?: boolean; saved?: boolean }) {
  const { catalogue, findCollege } = useCatalogue();
  const shortlist = usePlan("saved");
  const [filters, setFilters] = useState<Partial<Record<FilterKey | "query" | "budget", string>>>({});
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [compact, setCompact] = useState(false);
  const rows = catalogue.options.filter(option => (!saved || shortlist.ids.includes(option.collegeId))).flatMap(option => { const college = findCollege(option.collegeId); return college ? [{ option, college }] : []; });
  const enabled = Object.keys(filterTitles) as FilterKey[];
  function change(key: FilterKey | "query" | "budget", value: string) { setFilters(previous => ({ ...previous, [key]: value })); setPage(1); }
  function reset() { setFilters({}); setPage(1); }
  const active = Object.entries(filters).filter(([, value]) => Boolean(value)) as [FilterKey | "query" | "budget", string][];
  const matching = rows.filter(row =>
    (!filters.query || `${row.college.name} ${row.college.city}`.toLowerCase().includes(filters.query.trim().toLowerCase()))
    && (!filters.budget || (row.option.tuitionPaise !== null && row.option.tuitionPaise <= Number(filters.budget) * 100))
    && enabled.every(key => !filters[key] || getField(row, key) === filters[key])
  ).sort((a, b) => {
    if (sort === "fee") return (a.option.tuitionPaise ?? Infinity) - (b.option.tuitionPaise ?? Infinity);
    return a.college.name.localeCompare(b.college.name);
  });
  const visiblePage = Math.min(page, Math.max(1, Math.ceil(matching.length / 6)));
  const visible = matching.slice((visiblePage - 1) * 6, visiblePage * 6);
  return <div className="neet-browse">
    <Filters active={active.length} onReset={reset}>
      <div className="neet-filter-fields">
        <label className="field-label">College name<input className="field" type="search" value={filters.query ?? ""} onChange={event => change("query", event.target.value)} placeholder="Search colleges"/></label>
        {enabled.map(key => <SelectField key={key} label={filterTitles[key]} value={filters[key] ?? ""} values={Array.from(new Set(rows.map(row => getField(row, key)))).sort()} onChange={value => change(key, value)}/>)}
        <label className="field-label">Maximum annual tuition (INR)<input className="field" type="number" min={0} value={filters.budget ?? ""} onChange={event => change("budget", event.target.value)}/></label>
      </div>
    </Filters>
    <div className="neet-results-list">
      <div className="neet-toolbar"><p role="status"><strong>{matching.length}</strong> of {rows.length} seat options</p>
        <div className="action-row"><label className="field-label neet-sort">Sort by<select className="field" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="fee">Annual tuition</option><option value="name">College name</option></select></label>
        <button type="button" className="button button-outline" aria-pressed={compact} onClick={() => setCompact(!compact)}>{compact ? "Card view" : "Compact view"}</button></div>
      </div>
      {!!active.length && <div className="neet-chips" aria-label="Active filters">{active.map(([key, value]) => <button key={key} type="button" onClick={() => change(key, "")} aria-label={`Remove ${key} filter ${value}`}>{value} <X size={14} aria-hidden="true"/></button>)}</div>}
      {visible.length === 0 ? <EmptyState title="No matching options">Change your filters or try a different set of preferences.</EmptyState>
        : compact ? <div className="neet-table-wrap" role="region" aria-label="College options" tabIndex={0}><table className="neet-table"><thead><tr>{["College", "Course", "Quota", "Annual tuition"].map(item => <th scope="col" key={item}>{item}</th>)}</tr></thead><tbody>{visible.map(({ college, option }) => <tr key={option.id}><th scope="row"><Link href={href("colleges", student) + "/" + college.id}>{college.name}</Link></th><td>{option.course}</td><td>{option.quota}</td><td>{fee(option.tuitionPaise)}</td></tr>)}</tbody></table></div>
        : <div className="neet-card-stack">{visible.map(row => <Card key={row.option.id} row={row} student={student}/>)}</div>}
      <PageControls count={matching.length} page={visiblePage} onPage={setPage}/>
    </div>
  </div>;
}
