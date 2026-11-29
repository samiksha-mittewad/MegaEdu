"use client";

import Link from "next/link";
import { ArrowRight, Bookmark, GitCompareArrows, Info } from "lucide-react";
import type { ReactNode } from "react";
import { href, type Classification, type Tool } from "./model";
import { useCatalogue } from "./catalogue";
import { usePlan } from "./state";

export function Notice({ children }: { children?: ReactNode }) {
  const { catalogue, officialMode } = useCatalogue();
  return <div className="neet-notice"><Info size={19} aria-hidden="true"/><p><strong>{officialMode && !children ? "Historical comparison" : "Data availability"}</strong> {children ?? (officialMode ? `Published record years in this dataset: ${Array.from(new Set(catalogue.cutoffs.map(row => row.year))).sort().join(", ")}. Coverage varies by seat and round. Historical ranks do not determine eligibility or guarantee admission.` : "No reviewed official dataset has been published. Historical comparisons will appear when verified data are available.")}</p></div>;
}

const links: { tool: Tool; label: string }[] = [
  { tool: "predictor", label: "Predictor" }, { tool: "colleges", label: "Colleges" }, { tool: "cutoffs", label: "Cutoffs" },
  { tool: "compare", label: "Compare" }, { tool: "saved", label: "Shortlist" }, { tool: "choices", label: "Choice builder" },
];
export function ToolNav({ current, student }: { current: Tool; student?: boolean }) {
  const compare = usePlan("compare");
  const saved = usePlan("saved");
  return <nav aria-label="NEET tools" className="neet-tabs">
    {[...links, ...(student ? [{ tool: "history" as const, label: "Session history" }] : [])].map(({ tool, label }) => (
      <Link key={tool} href={href(tool, student)} aria-current={tool === current || (current === "results" && tool === "predictor") ? "page" : undefined}>
        {label}{tool === "compare" && compare.ids.length ? ` (${compare.ids.length})` : tool === "saved" && saved.ids.length ? ` (${saved.ids.length})` : ""}
      </Link>
    ))}
  </nav>;
}

export function PageHeading({ eyebrow = "NEET UG · Historical records", title, description }: { eyebrow?: string; title: string; description?: string }) {
  return <header className="neet-heading"><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></header>;
}

export function SelectField({ label, values, value, onChange, all = "Any" }: {
  label: string; values: readonly string[]; value: string; onChange: (value: string) => void; all?: string;
}) {
  return <label className="field-label">{label}<select className="field" value={value} onChange={event => onChange(event.target.value)}>
    <option value="">{all}</option>{values.map(item => <option key={item}>{item}</option>)}
  </select></label>;
}

export function CollegeActions({ id, student = false, details = true }: { id: string; student?: boolean; details?: boolean }) {
  const saved = usePlan("saved");
  const compare = usePlan("compare");
  const selected = compare.ids.includes(id);
  const bookmarked = saved.ids.includes(id);
  return <div className="action-row neet-card-actions">
    {details && <Link className="button button-outline" href={href("colleges", student) + "/" + id}>View details <ArrowRight size={15} aria-hidden="true"/></Link>}
    <button type="button" className="button button-outline" aria-pressed={bookmarked} onClick={() => saved.toggle(id)}><Bookmark size={16} aria-hidden="true"/>{bookmarked ? "Saved" : "Save college"}</button>
    <button type="button" className="button button-outline" aria-pressed={selected} disabled={!selected && compare.ids.length >= 4} onClick={() => compare.toggle(id)}><GitCompareArrows size={16} aria-hidden="true"/>{selected ? "Added to compare" : compare.ids.length >= 4 ? "Compare list full" : "Compare"}</button>
  </div>;
}

export function ClassificationBadge({ value }: { value: Classification }) {
  return <span className="neet-badge" data-kind={value}>{value}</span>;
}
