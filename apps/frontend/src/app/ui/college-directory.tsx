"use client";

import { Building2, MapPin } from "lucide-react";
import { useId, useState } from "react";
import { EmptyState } from "./states";

export type College = { id: string; name: string; city: string; state: string; type: string };

export function CollegeDirectory({ colleges }: { colleges: College[] }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const search = query.trim().toLowerCase();
  const visible = colleges.filter(college => (!state || college.state === state) && `${college.name} ${college.city} ${college.state} ${college.type}`.toLowerCase().includes(search));
  const states = Array.from(new Set(colleges.map(college => college.state))).sort();
  return <div className="directory-layout">
    <div className="directory-controls">
      <label className="field-label">Find a college<input type="search" className="field" value={query} onChange={event => setQuery(event.target.value)} placeholder="College, city or type" aria-controls={id}/></label>
      <label className="field-label">State<select className="field" value={state} onChange={event => setState(event.target.value)} aria-controls={id}><option value="">All listed states</option>{states.map(value => <option key={value}>{value}</option>)}</select></label>
      {(search || state) && <button type="button" className="button button-outline" onClick={() => { setQuery(""); setState(""); }}>Clear filters</button>}
    </div>
    <p className="field-hint" role="status">{visible.length} of {colleges.length} verified listings</p>
    <div id={id}>
      {visible.length ? <ul className="college-grid">{visible.map(college => <li className="college-card" key={college.id}>
        <Building2 size={20} className="text-megas-blue" aria-hidden="true"/>
        <h3>{college.name}</h3>
        <p className="flex items-center gap-1.5"><MapPin size={14} aria-hidden="true"/>{college.city}, {college.state}</p><p>{college.type}</p>
      </li>)}</ul> : <EmptyState title="No matching colleges">Try another name or clear the filters.</EmptyState>}
    </div>
  </div>;
}
