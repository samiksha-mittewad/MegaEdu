"use client";

import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/app/ui/states";
import { PageControls } from "./browse";
import { useCatalogue } from "./catalogue";
import { href, number, type Cutoff } from "./model";
import { Notice, PageHeading, SelectField } from "./shared";

export function encodeCsvCell(value: string | number) {
  const raw = String(value);
  const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const data = new Blob([rows.map(row => row.map(encodeCsvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(data);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const fields = { year: "Year", state: "State", course: "Course", category: "Seat category", quota: "Quota", round: "Round", authority: "Authority", rankType: "Rank type" } as const;
type Field = keyof typeof fields;
const columns = ["College", "Year", "Course", "Authority", "Quota", "Category", "Round", "Rank type", "Opening", "Closing", "Source", "Verification"];


export function Cutoffs({ student, collegeId, admin = false }: { student?: boolean; collegeId?: string; admin?: boolean }) {
  const { catalogue, findCollege, findOption, officialMode } = useCatalogue();
  const mapped = catalogue.cutoffs.flatMap(cutoff => {
    const option = findOption(cutoff.optionId);
    const college = option && findCollege(option.collegeId);
    return option && college ? [{ ...option, ...cutoff, college, state: college.state, year: String(cutoff.year) }] : [];
  });
  const rows = mapped.filter(row => !collegeId || row.collegeId === collegeId);
  const [filters, setFilters] = useState<Partial<Record<Field, string>>>({});
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("recent");
  const [page, setPage] = useState(1);
  const matching = rows.filter(row => row.college.name.toLowerCase().includes(search.trim().toLowerCase()) &&
    (Object.keys(fields) as Field[]).every(key => !filters[key] || row[key] === filters[key])
  ).sort((a,b) => sort === "name" ? a.college.name.localeCompare(b.college.name) : sort === "closing" ? a.rankType.localeCompare(b.rankType) || a.close - b.close : Number(b.year) - Number(a.year));
  const size = 8;
  return <>
    {!collegeId && !admin && <><PageHeading title="Historical cutoff explorer" description="Explore published opening and closing ranks by seat, year and round."/><Notice/></>}
    <div className="neet-panel neet-section neet-cutoff-controls">
      <div className="neet-filter-grid">
        {!collegeId && <label className="field-label">College name<input className="field" type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}/></label>}
        {(Object.keys(fields) as Field[]).filter(key => !collegeId || key !== "state").map(key => <SelectField key={key} label={fields[key]} value={filters[key] ?? ""} values={Array.from(new Set(rows.map(row => row[key]))).sort()} onChange={value => { setFilters(current => ({ ...current, [key]: value })); setPage(1); }}/>)}
        <label className="field-label">Sort by<select className="field" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="recent">Newest year</option><option value="name">College name</option><option value="closing">Closing rank by type</option></select></label>
      </div>
      <div className="action-row mt-4"><button type="button" className="button button-outline" onClick={() => { setFilters({}); setSearch(""); setSort("recent"); setPage(1); }}>Reset filters</button>
        <button type="button" className="button button-outline" disabled={!matching.length} onClick={() => downloadCsv(officialMode ? "historical-neet-cutoffs.csv" : "demonstration-neet-cutoffs.csv", [columns, ...matching.map(row => [row.college.name, row.year, row.course, row.authority, row.quota, row.category, row.round, row.rankType, row.open, row.close, row.source, row.verified ? "Official source" : "DEMONSTRATION — not verified"])])}>{officialMode ? "Export CSV" : "Export demo CSV"}</button></div>
    </div>
    <p className="field-hint my-3" role="status">{matching.length} matching {officialMode ? "published" : "synthetic"} records</p>
    {matching.length ? <div className="neet-table-wrap" tabIndex={0} role="region" aria-label="Historical cutoff table"><table className="neet-table">
      <thead><tr>{columns.map(column => <th scope="col" key={column}>{column}</th>)}</tr></thead>
      <tbody>{matching.slice((page - 1) * size, page * size).map(row => <tr key={row.id}>
        <th scope="row">{admin ? row.college.name : <Link href={href("colleges", student) + "/" + row.collegeId}>{row.college.name}</Link>}</th>
        <td>{row.year}</td><td>{row.course}</td><td>{row.authority}</td><td>{row.quota}</td><td>{row.category}</td><td>{row.round}</td><td>{row.rankType}</td><td>{number(row.open)}</td><td>{number(row.close)}</td><td>{row.verified ? <a href={row.source}>Official allotment file</a> : row.source}</td><td>{row.verified ? "Official source" : "Synthetic · Unverified"}</td>
      </tr>)}</tbody>
    </table></div> : <EmptyState title="No historical examples match">Try another year, quota or round.</EmptyState>}
    <PageControls count={matching.length} page={page} size={size} onPage={setPage}/>
  </>;
}

export function Trend({ rows }: { rows: Cutoff[] }) {
  const ordered = [...rows].sort((a,b) => a.year - b.year);
  if (!ordered.length) return <EmptyState title="Comparable history is unavailable"/>;
  const max = Math.max(...ordered.map(row => row.close));
  return <figure className="neet-trend"><figcaption className="field-hint">Closing {ordered[0].rankType} · lower AIR means a better examination rank. Only years with records are shown.</figcaption>
    <ul>{ordered.map(row => <li key={row.id}><span>{row.year}</span><div className="neet-bar" style={{ "--bar": `${row.close / max * 100}%` } as React.CSSProperties} aria-hidden="true"/><strong>{number(row.close)}</strong></li>)}</ul>
  </figure>;
}
