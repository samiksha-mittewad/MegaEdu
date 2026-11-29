"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";

const api = "/api/v1/records";
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2";
type Document = { id: string; originalName: string; status: string };
type Profile = { city: string | null; state: string | null; phone?: string; examName: string | null; marksPercent: number | null; documents: Document[] };
type Student = { id: string; name: string; email: string; mobile: string | null; emailVerified: boolean; createdAt: string; student: Profile | null };

async function request(path: string, options?: RequestInit) {
  const response = await fetch(api + path, { ...options, cache: "no-store" });
  if (response.status === 401) throw new Error("Your session expired. Sign in again and retry.");
  if (response.status === 403) throw new Error("Your account cannot access these records.");
  if (!response.ok) throw new Error(response.status === 422 ? "Check the supplied values or file format." : response.status === 413 ? "The PDF exceeds 8 MB." : "The request failed. Check your session and try again.");
  return response;
}

function Files({ docs, admin = false }: { docs: Document[]; admin?: boolean }) {
  return docs.length ? <ul className="mt-2 space-y-2">{docs.map(doc => <li key={doc.id}><a className="font-semibold text-blue-700 underline" href={api + (admin ? "/admin" : "/student") + "/documents/" + doc.id}>{doc.originalName}</a> <span className="text-sm text-slate-600">· {doc.status.replaceAll("_", " ")}</span></li>)}</ul> : <p>No documents submitted yet.</p>;
}

export function AdminStudentRecords() {
  const [rows, setRows] = useState<Student[]>([]);
  const [message, setMessage] = useState("");
  const [params, setParams] = useState("");
  const [page, setPage] = useState(1);
  const requestKey = JSON.stringify([params, page]);
  const [settledKey, setSettledKey] = useState("");
  const loading = settledKey !== requestKey;
  const [more, setMore] = useState(false);
  const [selected, setSelected] = useState<Student | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams(params);
    query.set("page", String(page));
    void request("/admin/students?" + query, { signal: controller.signal })
      .then(response => response.json())
      .then((students: Student[]) => {
        if (controller.signal.aborted) return;
        setMessage("");
        setRows(students.slice(0, 20));
        setMore(students.length > 20);
      })
      .catch(error => { if (!controller.signal.aborted) { setMessage(error.message); setRows([]); setMore(false); } })
      .finally(() => { if (!controller.signal.aborted) setSettledKey(requestKey); });
    return () => controller.abort();
  }, [params, page, requestKey]);

  return <section id="admin-students" className="admin-leads">
    <div className="rounded-xl bg-slate-50 p-5">
      <h2 className="text-2xl font-bold tracking-tight">Student directory</h2>
      <p className="mt-1 text-sm text-slate-600">Search academic records and review submitted documents.</p>
      <form className="mt-4 space-y-4 text-sm" onReset={() => { setParams(""); setPage(1); }} onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        setParams(new URLSearchParams(Array.from(values, ([key, value]) => [key, String(value).trim()] as [string, string]).filter(([, value]) => value)).toString());
        setPage(1);
      }}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>Search by name or email<input className={field} name="q" placeholder="Enter a name or email" maxLength={100}/></label>
          <label>Exam<input className={field} name="exam" placeholder="E.g. NEET" maxLength={80}/></label>
          <label>Documents<select className={field} name="docs"><option value="">Any status</option><option value="submitted">Has submissions</option><option value="missing">No submissions</option></select></label>
          <label>Minimum marks (%)<input className={field} name="min" type="number" min="0" max="100" step="any"/></label>
          <label>Maximum marks (%)<input className={field} name="max" type="number" min="0" max="100" step="any"/></label>
          <label>Sort by<select className={field} name="sort"><option value="">Name A–Z</option><option value="recent">Newest registration</option><option value="marks">Highest marks</option></select></label>
        </div>
        <div className="flex flex-wrap gap-3"><button className="button" disabled={loading}>Apply filters</button><button className="rounded-lg border border-slate-300 bg-white px-4 py-2" type="reset">Clear filters</button></div>
      </form>
    </div>
    <p className="my-4 text-sm text-slate-600" role="status">{loading ? "Loading student records…" : message || (rows.length ? `Page ${page} · ${rows.length} students` : "No matching students.")}</p>
    {!loading && rows.length > 0 && <div className="admin-table-wrap"><table>
      <caption className="sr-only">Student search results</caption>
      <thead><tr><th scope="col">Student</th><th scope="col">Exam</th><th scope="col">Marks</th><th scope="col">Documents</th><th scope="col">Record</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td><strong className="block">{row.name}</strong><span className="text-slate-500">{row.email}</span></td>
        <td>{row.student?.examName || "—"}</td><td>{row.student?.marksPercent != null ? row.student.marksPercent + "%" : "—"}</td>
        <td><span className="admin-status">{row.student?.documents.length ?? 0} submitted</span></td>
        <td><button className="font-semibold text-blue-700 underline" aria-label={"Open record for " + row.name} onClick={() => { setSelected(row); dialog.current?.showModal(); }}>Open record</button></td>
      </tr>)}</tbody>
    </table></div>}
    {(page > 1 || more) && <nav aria-label="Student directory pages" className="mt-4 flex gap-4 text-sm font-semibold text-blue-700">
      <button disabled={page === 1 || loading} className="disabled:opacity-40" onClick={() => setPage(page - 1)}>Previous</button>
      <button disabled={!more || loading} className="disabled:opacity-40" onClick={() => setPage(page + 1)}>Next</button>
    </nav>}
    <dialog ref={dialog} aria-labelledby="student-record-title" className="m-auto max-h-[85vh] w-[min(92vw,42rem)] overflow-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/60">
      {selected && <>
        <header className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
          <div><h3 id="student-record-title" className="text-2xl font-bold">{selected.name}</h3><p className="text-sm text-slate-600">{selected.emailVerified ? "Verified email" : "Unverified email"}</p></div>
          <form method="dialog"><button className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Close</button></form>
        </header>
        <dl className="my-5 grid gap-4 text-sm sm:grid-cols-2">
          {[
            ["Email", selected.email], ["Phone", selected.mobile || selected.student?.phone || "Not provided"],
            ["Location", [selected.student?.city, selected.student?.state].filter(Boolean).join(", ") || "Not provided"],
            ["Exam", selected.student?.examName || "Not provided"],
            ["Marks", selected.student?.marksPercent != null ? selected.student.marksPercent + "%" : "Not provided"],
            ["Registered", new Date(selected.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })],
          ].map(([label, value]) => <div key={label} className="break-words"><dt className="text-slate-500">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
        </dl>
        <section className="rounded-xl bg-slate-50 p-4"><h4 className="font-bold">Submitted documents</h4><Files docs={selected.student?.documents ?? []} admin/></section>
      </>}
    </dialog>
  </section>;
}

export function StudentSubmissions() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() { setProfile(await (await request("/student/profile")).json()); setLoaded(true); }
  useEffect(() => {
    const controller = new AbortController();
    void request("/student/profile", { signal: controller.signal })
      .then(response => response.json())
      .then((data: Profile | null) => {
        if (controller.signal.aborted) return;
        setProfile(data);
        setLoaded(true);
      })
      .catch(error => { if (!controller.signal.aborted) setMessage(error.message); });
    return () => controller.abort();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>, upload: boolean) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    try {
      if (upload) {
        const file = values.get("document");
        if (!(file instanceof File) || file.size > 8 * 1024 * 1024) throw new Error("Choose a PDF of up to 8 MB.");
        await request("/student/documents", { method: "POST", headers: { "Content-Type": "application/pdf", "X-File-Name": file.name }, body: file });
        form.reset();
      } else {
        const value = values.get("marksPercent");
        await request("/student/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...Object.fromEntries(values), marksPercent: value === "" ? null : Number(value) }) });
      }
      await refresh();
      setMessage(upload ? "Document submitted." : "Profile details saved.");
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  return <section className="student-panel student-account mt-5">
    <h2 className="text-xl font-bold">Academic details and documents</h2>
    {loaded && <><form className="my-4 grid gap-3 sm:grid-cols-2" onSubmit={event => void submit(event, false)}>
      <label>City<input className={field} name="city" defaultValue={profile?.city ?? ""} maxLength={100}/></label>
      <label>State<input className={field} name="state" defaultValue={profile?.state ?? ""} maxLength={100}/></label>
      <label>Exam or qualification<input className={field} name="examName" defaultValue={profile?.examName ?? ""} maxLength={80}/></label>
      <label>Marks (%)<input className={field} type="number" name="marksPercent" min="0" max="100" step="any" defaultValue={profile?.marksPercent ?? ""}/></label>
      <button className="button justify-center" disabled={busy}>Save academic details</button>
    </form>
    <form className="my-4 flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4" onSubmit={event => void submit(event, true)}>
      <label>Academic document (PDF, up to 8 MB)<input className={field} type="file" name="document" accept=".pdf,application/pdf" required/></label>
      <button className="button" disabled={busy}>Upload PDF</button>
    </form><Files docs={profile?.documents ?? []}/></>}
    <p className="mt-3" role="status">{message || (loaded ? "" : "Loading your profile…")}</p>
  </section>;
}
