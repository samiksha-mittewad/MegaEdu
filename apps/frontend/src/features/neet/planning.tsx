"use client";

import { ArrowDown, ArrowUp, Bookmark, GripVertical, MapPin, X } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { EmptyState } from "@/app/ui/states";
import { Browser, ReportButton } from "./browse";
import { Cutoffs, downloadCsv, Trend } from "./cutoffs";
import { useCatalogue } from "./catalogue";
import { fee, href, number } from "./model";
import { ClassificationBadge, CollegeActions, Notice, PageHeading } from "./shared";
import { AccountShortlist, SavedPredictions } from "./student-account";
import { usePlan, usePredictions } from "./state";

export function CollegeDetails({ id, student }: { id: string; student?: boolean }) {
  const { catalogue, findCollege } = useCatalogue();
  const college = findCollege(id);
  const options = catalogue.options.filter(item => item.collegeId === id);
  if (!college) return <EmptyState title="College unavailable">This college is outside the published dataset.</EmptyState>;
  return <>
    <Link className="text-action" href={href("colleges", student)}>← Medical college explorer</Link>
    <PageHeading eyebrow="Medical college profile · Published records" title={college.name} description={`${college.city}, ${college.state} · ${college.ownership} institution`}/>
    <Notice/>
    <div className="my-4"><CollegeActions details={false} id={id} student={student}/></div>
    <section className="neet-section"><h2>Course and seat options</h2><p className="field-hint">Tuition examples exclude hostel and other charges.</p>
      <div className="neet-detail-grid">{options.map(option => <article className="neet-panel" key={option.id}>
        <h3>{option.course} · {option.quota}</h3><p>{option.authority} · {option.category} · {option.round}</p>
        <dl className="neet-card-data"><div><dt>Duration</dt><dd>{option.duration ?? "Not available"}</dd></div><div><dt>Intake</dt><dd>{option.intake ?? "Not available"}</dd></div><div><dt>Annual tuition</dt><dd>{fee(option.tuitionPaise)}</dd></div></dl>
        {(["AIR", "State merit rank"] as const).map(rankType => { const rows = catalogue.cutoffs.filter(row => row.optionId === option.id && row.rankType === rankType); return rows.length ? <Trend key={rankType} rows={rows}/> : null; })}
      </article>)}</div>
    </section>
    <section className="neet-section"><h2>Historical cutoffs</h2><Cutoffs student={student} collegeId={id}/></section>
    <div className="action-row"><Link className="button button-outline" href={href("colleges", student)}>Explore other colleges</Link><Link className="button" href="/#contact">Request counselling</Link></div>
  </>;
}

function AddCollege({ exclude, onAdd, disabled }: { exclude: string[]; onAdd: (id: string) => void; disabled?: boolean }) {
  const { catalogue } = useCatalogue();
  const [id, setId] = useState("");
  const options = catalogue.colleges.filter(college => !exclude.includes(college.id));
  return <form className="neet-add" onSubmit={event => {
    event.preventDefault();
    if (id && !exclude.includes(id)) { onAdd(id); setId(""); }
  }}>
    <label className="field-label">Choose a college<select className="field" value={id} onChange={event => setId(event.target.value)} disabled={disabled}>
      <option value="">Select a college</option>{options.map(college => <option key={college.id} value={college.id}>{college.name}</option>)}
    </select></label><button className="button" disabled={!id || disabled}>Add college</button>
  </form>;
}

export function Compare({ student }: { student?: boolean }) {
  const { catalogue, findCollege } = useCatalogue();
  const list = usePlan("compare");
  const { active } = usePredictions();
  const [diff, setDiff] = useState(false);
  const [options, setOptions] = useState<Record<string, string>>({});
  const colleges = list.ids.flatMap(id => { const college = findCollege(id); return college ? [college] : []; });
  const columns = colleges.map(college => {
    const available = catalogue.options.filter(option => option.collegeId === college.id);
    const selected = available.find(option => option.id === options[college.id]) ?? available[0];
    const history = catalogue.cutoffs.filter(row => row.optionId === selected.id);
    return { college, available, selected, history };
  });
  const rows = [
    { label: "Location", values: columns.map(({college}) => `${college.city}, ${college.state}`) },
    { label: "Ownership", values: columns.map(({college}) => college.ownership) },
    { label: "Course", values: columns.map(({selected}) => selected.course) },
    { label: "Counselling authority", values: columns.map(({selected}) => selected.authority) },
    { label: "Quota", values: columns.map(({selected}) => selected.quota) },
    { label: "Annual tuition", values: columns.map(({selected}) => fee(selected.tuitionPaise)) },
    { label: "Intake", values: columns.map(({selected}) => selected.intake == null ? "Not available" : String(selected.intake)) },
    ...(["AIR", "State merit rank"] as const).map(type => ({ label: `Closing ${type} by year`, values: columns.map(({history}) => history.filter(row => row.rankType === type).map(row => `${row.year}: ${number(row.close)}`).join(" · ") || "Not available") })),
    { label: "Published closing AIR", values: columns.map(({selected}) => { const rank = active?.historicalMatches?.[selected.id]?.referenceClosingAir ?? selected.estimatedClosingRank; return rank === null ? "Not available" : number(rank); }) },
    { label: "Prediction-session classification", values: columns.map(({selected}) => active?.optionIds.includes(selected.id) ? active.historicalMatches?.[selected.id]?.classification ?? selected.classification : "Not in active results") },
  ];
  return <>
    <PageHeading title="Compare medical colleges" description="Put up to four colleges side by side. Choose a seat option for each college."/><Notice/>
    <div className="neet-panel my-5"><p role="status">{list.ids.length} of 4 colleges selected</p>
      <div className="neet-chips">{colleges.map(college => <button key={college.id} type="button" onClick={() => list.toggle(college.id)} aria-label={`Remove ${college.name} from comparison`}>{college.name} <X size={15} aria-hidden="true"/></button>)}</div>
      <AddCollege exclude={list.ids} disabled={list.ids.length >= 4} onAdd={list.toggle}/>
      {list.ids.length > 0 && <button className="text-action" type="button" onClick={() => list.update([])}>Clear comparison</button>}
    </div>
    {!columns.length ? <EmptyState title="Add colleges to compare">Choose from the catalogue or start in the <Link href={href("colleges", student)} className="text-action">medical college explorer</Link>.</EmptyState>
      : <>
        <label className="neet-check mb-4"><input type="checkbox" checked={diff} onChange={event => setDiff(event.target.checked)}/>Highlight differing values</label>
        <div className="neet-table-wrap" role="region" aria-label="Comparison table" tabIndex={0}><table className="neet-table neet-compare">
          <thead><tr><th scope="col">College</th>{columns.map(({college, available, selected}) => <th scope="col" key={college.id}><Link href={href("colleges", student) + "/" + college.id}>{college.name}</Link>
            <label className="field-label mt-2">Seat option<select className="field" value={selected.id} onChange={event => setOptions({ ...options, [college.id]: event.target.value })}>{available.map(option => <option key={option.id} value={option.id}>{option.course} · {option.quota}</option>)}</select></label>
          </th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.label} data-different={diff && new Set(row.values).size > 1}><th scope="row">{row.label}</th>{row.values.map((value,index) => <td key={columns[index].college.id}>{row.label.startsWith("Prediction") && value !== "Not in active results" ? <ClassificationBadge value={active?.historicalMatches?.[columns[index].selected.id]?.classification ?? columns[index].selected.classification}/> : value}</td>)}</tr>)}</tbody>
        </table></div>
      </>}
  </>;
}

export function Shortlist({ student }: { student?: boolean }) {
  const saved = usePlan("saved");
  const compare = usePlan("compare");
  const confirm = useRef<HTMLDialogElement>(null);
  return <>
    <PageHeading title="Your college shortlist" description="Saved on this browser. Your shortlist is not synchronized to an account."/><Notice/>
    <div className="action-row my-5">
      <Link className="button" href={href("choices", student)}>Open choice builder</Link>
      <Link className="button button-outline" href={href("compare", student)} onClick={() => compare.update(Array.from(new Set([...compare.ids,...saved.ids])).slice(0,4))}>Compare saved colleges</Link>
      <button type="button" className="button button-outline" disabled={!saved.ids.length} onClick={() => confirm.current?.showModal()}>Clear shortlist</button>
    </div>
    <dialog className="confirm-dialog" ref={confirm} aria-labelledby="clear-saved"><h3 id="clear-saved">Clear the local shortlist?</h3><p>Comparison and choice order stay available.</p><div className="action-row"><button className="button button-outline" onClick={() => confirm.current?.close()}>Cancel</button><button className="button" onClick={() => { saved.update([]); confirm.current?.close(); }}>Clear shortlist</button></div></dialog>
    {student && <AccountShortlist/>}
    {saved.ids.length ? <Browser student={student} saved/> : <EmptyState title="No colleges saved yet"><Link className="text-action" href={href("colleges", student)}>Explore medical colleges</Link></EmptyState>}
  </>;
}

export function Choices() {
  const { findCollege } = useCatalogue();
  const saved = usePlan("saved");
  const choices = usePlan("choices");
  const drag = useRef<string>(null);
  const [status, setStatus] = useState("");
  function reorder(id: string, target: number) {
    const next = choices.ids.filter(value => value !== id);
    next.splice(target, 0, id);
    choices.update(next);
    setStatus(`${findCollege(id)?.name} moved to preference ${target + 1}.`);
  }
  return <>
    <PageHeading title="Build your choice list" description="Order the colleges yourself. This local planner never submits choices to a counselling authority."/><Notice/>
    <div className="neet-panel my-5">
      <div className="action-row"><button type="button" className="button button-outline" disabled={!saved.ids.some(id => !choices.ids.includes(id))} onClick={() => { choices.update(Array.from(new Set([...choices.ids,...saved.ids]))); setStatus("Shortlist imported."); }}><Bookmark size={16} aria-hidden="true"/>Import shortlist</button>
      <button type="button" className="button button-outline" disabled={!choices.ids.length} onClick={() => downloadCsv("neet-choices.csv", [["Preference", "College", "City", "Status"], ...choices.ids.map((id,index) => [index+1,findCollege(id)?.name ?? "",findCollege(id)?.city ?? "", "PLANNING ONLY"])])}>Export choice list</button></div>
      <AddCollege exclude={choices.ids} onAdd={id => { choices.update([...choices.ids,id]); setStatus("College added."); }}/>
    </div>
    <p aria-live="polite" className="sr-only">{status}</p>
    {choices.ids.length ? <ol className="neet-choice-list">{choices.ids.map((id,index) => {
      const college = findCollege(id);
      if (!college) return null;
      return <li key={id} draggable onDragStart={event => { drag.current = id; event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", id); }} onDragEnd={() => { drag.current = null; }} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); if (drag.current) reorder(drag.current,index); drag.current = null; }}>
        <GripVertical aria-hidden="true" size={18}/><span className="neet-order">{index+1}</span><div><strong>{college.name}</strong><small><MapPin size={13} aria-hidden="true"/>{college.city}, {college.state}</small></div>
        <div className="action-row"><button type="button" className="icon-button" aria-label={`Move ${college.name} up`} disabled={index===0} onClick={() => reorder(id,index-1)}><ArrowUp size={17} aria-hidden="true"/></button><button type="button" className="icon-button" aria-label={`Move ${college.name} down`} disabled={index===choices.ids.length-1} onClick={() => reorder(id,index+1)}><ArrowDown size={17} aria-hidden="true"/></button><button type="button" className="icon-button" aria-label={`Remove ${college.name}`} onClick={() => choices.update(choices.ids.filter(value => value!==id))}><X size={17} aria-hidden="true"/></button></div>
      </li>;
    })}</ol> : <EmptyState title="Your list is empty">Add a college or import your locally saved shortlist.</EmptyState>}
  </>;
}

export function History() {
  const sessions = usePredictions();
  return <>
    <PageHeading title="Prediction session history" description="Recent predictions in this tab. Refreshing clears this history."/><Notice/>
    <SavedPredictions/>
    {sessions.sessions.length ? <div className="neet-table-wrap my-5" role="region" aria-label="Prediction history" tabIndex={0}><table className="neet-table"><thead><tr>{["Date", "NEET year", "AIR", "Course", "Authority", "Actions"].map(item => <th key={item} scope="col">{item}</th>)}</tr></thead>
      <tbody>{sessions.sessions.map(item => <tr key={item.id}><th scope="row">{new Date(item.createdAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</th><td>{item.input.year}</td><td>{number(Number(item.input.air))}</td><td>{item.input.course}</td><td>{item.input.authority}</td><td><div className="action-row"><Link className="button button-outline" href={href("results",true)} onClick={() => sessions.select(item.id)}>View results</Link><ReportButton session={item}/></div></td></tr>)}</tbody></table></div>
      : <div className="my-5"><EmptyState title="No sessions in this tab"><Link href={href("predictor",true)} className="text-action">Start a prediction</Link></EmptyState></div>}
  </>;
}
