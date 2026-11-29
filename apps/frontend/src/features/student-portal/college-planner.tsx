"use client";
import { useEffect, useState, type FormEvent } from "react";
import { request, safeWebsite, type College } from "./client";

type Saved = { college: College; label: string | null; notes: string | null };
type Choice = { college: College; course: string; notes: string };
type List = { id: string; name: string; choices: Choice[]; sharedWith?: string | null };
const tags = ["Highly Interested", "Considering", "Backup Option"];
const filters = [["q", "College name"], ["city", "City"], ["state", "State"], ["type", "Institution type"]];

export function CollegePlanner({ section }: { section: "colleges" | "shortlist" | "choices" }) {
  const [saved, setSaved] = useState<Saved[]>([]);
  const [lists, setLists] = useState<List[]>([]);
  const [rows, setRows] = useState<College[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [comparison, setComparison] = useState<College[]>([]);
  const [detail, setDetail] = useState<College>();
  const [editing, setEditing] = useState<List>();
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [pending, setPending] = useState(false);
  async function mutate(action: () => Promise<unknown>, message: string) {
    setPending(true);
    setError("");
    setFeedback("");
    try {
      await action();
      const [nextSaved, nextLists] = await Promise.all([request<Saved[]>("/shortlist"), request<List[]>("/choices")]);
      setSaved(nextSaved); setLists(nextLists); setFeedback(message);
    } catch (failure) { setError((failure as Error).message); }
    finally { setPending(false); }
  }
  useEffect(() => {
    let active = true;
    Promise.all([request<Saved[]>("/shortlist"), request<List[]>("/choices")])
      .then(([shortlist, preferences]) => { if (active) { setSaved(shortlist); setLists(preferences); } })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (section !== "colleges") return;
    let active = true;
    request<{ items: College[]; total: number }>(`/colleges?page=${page}&${search}`)
      .then(result => { if (active) { setRows(result.items); setTotal(result.total); } })
      .catch(failure => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [section, search, page]);
  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPage(1);
    setSearch(new URLSearchParams(Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value)])).toString());
  }
  function compare(college: College) {
    setComparison(current => current.some(item => item.id === college.id) ? current.filter(item => item.id !== college.id) : [...current, college].slice(0, 4));
  }
  function storeList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    const data = { name: editing.name, choices: editing.choices.map(({ college, course, notes }) => ({ collegeId: college.id, course, notes })) };
    void mutate(async () => {
      await request(editing.id ? "/choices/" + editing.id : "/choices", editing.id ? "PUT" : "POST", data);
      setEditing(undefined);
    }, "Choice list saved.");
  }
  function move(index: number, delta: number) {
    if (!editing) return;
    const choices = [...editing.choices];
    [choices[index], choices[index + delta]] = [choices[index + delta], choices[index]];
    setEditing({ ...editing, choices });
  }
  return <div className="journey-stack">
    {section === "colleges" && <form onSubmit={find} className="student-panel journey-stack">
      <div className="journey-columns">{filters.map(([key, label]) => <label key={key}>{label}<input name={key} maxLength={100}/></label>)}
      <label>Sort by<select name="sort"><option value="name">Name</option><option value="recent">Recently verified</option></select></label></div>
      <label className="journey-check"><input type="checkbox" name="suggested" value="yes"/> Match my preferred locations or institution types</label>
      <div><button className="button">Search colleges</button></div>
      {search.includes("suggested=yes") && <p>Matches use your saved location and ownership preferences. They do not estimate admission eligibility.</p>}
    </form>}
    {error && <p role="alert">{error}</p>}
    <span role="status">{feedback}</span>
    {section !== "choices" && <>
      <div className="journey-columns">
        {(section === "colleges" ? rows : saved.map(item => item.college)).map(college => {
          const entry = saved.find(item => item.college.id === college.id);
          const selected = comparison.some(item => item.id === college.id);
          return <article className="student-panel journey-stack" key={college.id}>
            <div><h2>{college.name}</h2><p>{college.city}, {college.state} · {college.type}</p></div>
            <div className="journey-actions">
              <button type="button" onClick={() => setDetail(current => current?.id === college.id ? undefined : college)} aria-expanded={detail?.id === college.id}>Details</button>
              <button type="button" disabled={pending} onClick={() => void mutate(() => request("/shortlist/" + college.id, entry ? "DELETE" : "PUT", entry ? undefined : {}), entry ? "College removed." : "College saved.")}>{entry ? "Remove" : "Save college"}</button>
              <button type="button" disabled={!selected && comparison.length >= 4} aria-pressed={selected} onClick={() => compare(college)}>Compare</button>
            </div>
            {detail?.id === college.id && <div><p>Verified fee, seat intake and recognition details are unavailable in this directory.</p>
              {safeWebsite(college.officialWebsite) && <a href={safeWebsite(college.officialWebsite)}>Official college website</a>}</div>}
            {section === "shortlist" && <form className="journey-stack" onSubmit={event => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              void mutate(() => request("/shortlist/" + college.id, "PUT", { label: data.get("label") || null, notes: data.get("notes") }), "Shortlist notes saved.");
            }}>
              <label>Interest<select name="label" defaultValue={entry?.label ?? ""}><option value="">No label</option>{tags.map(tag => <option key={tag}>{tag}</option>)}</select></label>
              <label>Personal notes<textarea name="notes" maxLength={500} defaultValue={entry?.notes ?? ""}/></label>
              <button disabled={pending}>Save notes</button>
            </form>}
          </article>;
        })}
      </div>
      {(section === "colleges" ? rows.length === 0 : saved.length === 0) && <p>{section === "colleges" ? "No verified colleges match this search." : "Your shortlist is empty."}</p>}
      {section === "colleges" && <div className="journey-actions"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span>{total} colleges · Page {page}</span><button disabled={page * 12 >= total} onClick={() => setPage(page + 1)}>Next</button></div>}
      {comparison.length > 0 && <section className="student-panel journey-stack"><h2>Compare colleges</h2>
        <div className="journey-columns">{comparison.map(college => <div key={college.id}><h3>{college.name}</h3><p>{college.city}, {college.state}</p><p>{college.type}</p>
          <button onClick={() => compare(college)}>Remove from comparison</button></div>)}</div>
      </section>}
    </>}
    {section === "choices" && <>
      <p>Use these lists to plan your choices. Submit official preferences through the relevant admission authority.</p>
      <div><button className="button" onClick={() => setEditing({ id: "", name: "", choices: [] })}>New choice list</button></div>
      {lists.map(list => <section className="student-panel journey-stack" key={list.id}><h2>{list.name}</h2>
        <ol>{list.choices.map((choice, index) => <li key={index}>{choice.college.name}{choice.course && ` · ${choice.course}`}</li>)}</ol>
        <p>{list.sharedWith ? `Shared with ${list.sharedWith}. Your counsellor can see future edits until you stop sharing or the assignment ends.` : "Private to you."}</p>
        <div className="journey-actions"><button disabled={pending} onClick={() => {
          if (list.sharedWith || confirm("Share this list and its personal notes with your assigned counsellor?")) {
            void mutate(() => request(`/services/choices/${list.id}/share`, "PUT", { share: !list.sharedWith }), list.sharedWith ? "Sharing stopped." : "List shared.");
          }
        }}>{list.sharedWith ? "Stop sharing" : "Share with counsellor"}</button><button onClick={() => setEditing(list)}>Edit</button><button onClick={() => setEditing({ ...list, id: "", name: `${list.name.slice(0, 93)} (copy)` })}>Duplicate</button>
          <button disabled={pending} onClick={() => { if (confirm("Delete this choice list?")) void mutate(() => request("/choices/" + list.id, "DELETE"), "List deleted."); }}>Delete</button>
          <a download="choice-list.txt" href={"data:text/plain;charset=utf-8," + encodeURIComponent([list.name, ...list.choices.map((choice, index) => `${index + 1}. ${choice.college.name} — ${choice.course}\n${choice.notes}`)].join("\n"))}>Export list</a></div>
      </section>)}
      {editing && <form className="student-panel journey-stack" onSubmit={storeList}>
        <h2>{editing.id ? "Edit choice list" : "Create choice list"}</h2>
        <label>List name<input required maxLength={100} value={editing.name} onChange={event => setEditing({ ...editing, name: event.target.value })}/></label>
        <label>Add a shortlisted college<select value="" onChange={event => {
          const college = saved.find(item => item.college.id === event.target.value)?.college;
          if (college && editing.choices.length < 50) setEditing({ ...editing, choices: [...editing.choices, { college, course: "", notes: "" }] });
        }}><option value="">Choose a college</option>{saved.map(({ college }) => <option key={college.id} value={college.id}>{college.name}</option>)}</select></label>
        {editing.choices.map((choice, index) => <fieldset key={index} className="journey-stack"><legend>{index + 1}. {choice.college.name}</legend>
          <label>Course of interest<input maxLength={100} value={choice.course} onChange={event => setEditing({ ...editing, choices: editing.choices.map((item, i) => i === index ? { ...item, course: event.target.value } : item) })}/></label>
          <label>Personal notes<input maxLength={500} value={choice.notes} onChange={event => setEditing({ ...editing, choices: editing.choices.map((item, i) => i === index ? { ...item, notes: event.target.value } : item) })}/></label>
          <div className="journey-actions"><button type="button" disabled={index === 0} onClick={() => move(index, -1)}>Move up</button>
            <button type="button" disabled={index === editing.choices.length - 1} onClick={() => move(index, 1)}>Move down</button>
            <button type="button" onClick={() => setEditing({ ...editing, choices: editing.choices.filter((_, i) => i !== index) })}>Remove choice</button></div>
        </fieldset>)}
        <div className="journey-actions"><button className="button" disabled={pending}>Save list</button><button type="button" onClick={() => setEditing(undefined)}>Close editor</button></div>
      </form>}
    </>}
  </div>;
}
