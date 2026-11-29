"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Download, FileText } from "lucide-react";
import { EmptyState, Skeleton } from "./ui/states";
import { useUnsavedChanges } from "./ui/use-unsaved";

const api = "/api/v1/records";
const field = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2";
type Document = { id: string; originalName: string; status: string; sizeBytes: number };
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
  return docs.length ? <ul className="document-list">{docs.map(doc => <li key={doc.id}>
    <FileText size={19} aria-hidden="true"/>
    <div><strong>{doc.originalName}</strong><small>{doc.status.replaceAll("_", " ")} · {Math.max(1, Math.ceil(doc.sizeBytes / 1024))} KB</small></div>
    <a href={api + (admin ? "/admin" : "/student") + "/documents/" + doc.id} aria-label={`Download ${doc.originalName}`}><Download size={17} aria-hidden="true"/> Download</a>
  </li>)}</ul> : <EmptyState title="No documents submitted">{admin ? "This student hasn’t submitted an academic PDF." : "Upload an academic PDF when you’re ready."}</EmptyState>;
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

  useEffect(() => { if (selected) dialog.current?.showModal(); }, [selected]);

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
    {loading && <Skeleton label="Loading student records"/>}
    {!loading && rows.length > 0 && <div className="admin-table-wrap" role="region" aria-label="Student directory table" tabIndex={0}><table>
      <caption className="sr-only">Student search results</caption>
      <thead><tr><th scope="col">Student</th><th scope="col">Exam</th><th scope="col">Marks</th><th scope="col">Documents</th><th scope="col">Record</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}>
        <td><strong className="block">{row.name}</strong><span className="text-slate-500">{row.email}</span></td>
        <td>{row.student?.examName || "—"}</td><td>{row.student?.marksPercent != null ? row.student.marksPercent + "%" : "—"}</td>
        <td><span className="admin-status">{row.student?.documents.length ?? 0} submitted</span></td>
        <td><button className="font-semibold text-blue-700 underline" aria-label={"Open record for " + row.name} onClick={() => setSelected(row)}>Open record</button></td>
      </tr>)}</tbody>
    </table></div>}
    {(page > 1 || more) && <nav aria-label="Student directory pages" className="mt-4 flex gap-4 text-sm font-semibold text-blue-700">
      <button disabled={page === 1 || loading} className="disabled:opacity-40" onClick={() => setPage(page - 1)}>Previous</button>
      <button disabled={!more || loading} className="disabled:opacity-40" onClick={() => setPage(page + 1)}>Next</button>
    </nav>}
    <dialog ref={dialog} onClose={() => setSelected(null)} aria-labelledby="student-record-title" className="confirm-dialog m-auto max-h-[85vh] w-[min(92vw,42rem)] overflow-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-950/60">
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

type AcademicFields = { city: string; state: string; examName: string; marksPercent: string };
const academicFields = [
  { name: "city", label: "City", maxLength: 100 },
  { name: "state", label: "State", maxLength: 100 },
  { name: "examName", label: "Exam or qualification", maxLength: 80 },
] as const;

function toFields(profile: Profile | null): AcademicFields {
  return { city: profile?.city ?? "", state: profile?.state ?? "", examName: profile?.examName ?? "", marksPercent: profile?.marksPercent?.toString() ?? "" };
}

function uploadPdf(file: File, report: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", api + "/student/documents");
    xhr.timeout = 60000;
    xhr.setRequestHeader("Content-Type", "application/pdf");
    xhr.setRequestHeader("X-File-Name", file.name);
    xhr.upload.onprogress = event => { if (event.lengthComputable) report(Math.round(100 * event.loaded / event.total)); };
    xhr.onload = () => {
      if (xhr.status === 201) resolve();
      else reject(new Error(xhr.status === 413 ? "The PDF exceeds 8 MB." : xhr.status === 422 ? "Use a valid PDF and a simple filename." : xhr.status === 401 ? "Sign in again to upload a document." : "The document couldn’t be uploaded. Try again."));
    };
    xhr.onerror = xhr.ontimeout = () => reject(new Error("The upload was interrupted. Please try again."));
    xhr.send(file);
  });
}

export function StudentSubmissions() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [draft, setDraft] = useState<AcademicFields | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [message, setMessage] = useState<{ text: string; error?: boolean }>();
  const [uploadStatus, setUploadStatus] = useState<{ text: string; error?: boolean }>();
  useUnsavedChanges(draft !== null && JSON.stringify(draft) !== JSON.stringify(toFields(profile)));

  useEffect(() => {
    const controller = new AbortController();
    void request("/student/profile", { signal: controller.signal })
      .then(response => response.json())
      .then((data: Profile | null) => {
        if (controller.signal.aborted) return;
        setProfile(data);
        setLoaded(true);
      })
      .catch(error => { if (!controller.signal.aborted) setLoadError(error.message); });
    return () => controller.abort();
  }, [attempt]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setBusy(true);
    setMessage(undefined);
    const fields = { city: draft.city.trim(), state: draft.state.trim(), examName: draft.examName.trim(), marksPercent: draft.marksPercent === "" ? null : Number(draft.marksPercent) };
    try {
      await request("/student/profile", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) });
      setProfile(current => ({ ...fields, documents: current?.documents ?? [] }));
      setDraft(null);
      setMessage({ text: "Academic details saved." });
    } catch (error) { setMessage({ text: (error as Error).message, error: true }); }
    finally { setBusy(false); }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const file = new FormData(form).get("document");
    if (!(file instanceof File) || !/^[\w .()-]{1,110}\.pdf$/i.test(file.name) || file.size > 8 * 1024 * 1024 || !file.size) {
      setUploadStatus({ text: "Choose a PDF up to 8 MB with a simple filename.", error: true });
      return;
    }
    setUploading(true);
    setProgress(undefined);
    setUploadStatus(undefined);
    try {
      await uploadPdf(file, setProgress);
      form.reset();
      setUploadStatus({ text: "Document submitted." });
      try { setProfile(await (await request("/student/profile")).json()); }
      catch { setUploadStatus({ text: "Document submitted. Reload this page to see it in your list." }); }
    } catch (error) { setUploadStatus({ text: (error as Error).message, error: true }); }
    finally { setUploading(false); }
  }

  if (loadError) return <section className="student-panel mt-4"><h2 className="font-bold">Academic details and documents</h2><p role="alert">{loadError}</p><button type="button" className="text-action" onClick={() => { setLoadError(""); setAttempt(attempt + 1); }}>Try again</button></section>;
  if (!loaded) return <section className="student-panel mt-4"><Skeleton label="Loading academic details and documents"/></section>;
  return <div className="profile-sections">
    <section className="student-panel student-account">
      <h2 className="text-lg font-bold">Academic details</h2>
      {draft ? <form className="my-3 grid gap-3" onSubmit={save} aria-label="Edit academic details">
        <div className="form-grid">
          {academicFields.map(({ name, label, maxLength }) => <label className="field-label" key={name}>{label}<input className="field" value={draft[name]} onChange={event => setDraft({ ...draft, [name]: event.target.value })} maxLength={maxLength} disabled={busy}/></label>)}
          <label className="field-label">Marks (%)<input className="field" type="number" min="0" max="100" step="any" value={draft.marksPercent} onChange={event => setDraft({ ...draft, marksPercent: event.target.value })} disabled={busy}/></label>
        </div>
        <div className="action-row"><button className="button" disabled={busy}>{busy ? "Saving…" : "Save academic details"}</button><button type="button" className="button button-outline" disabled={busy} onClick={() => { setDraft(null); setMessage(undefined); }}>Cancel</button></div>
      </form> : <>
        <dl>{academicFields.map(({ name, label }) => <div key={name}><dt>{label}</dt><dd>{profile?.[name] || "Not provided"}</dd></div>)}<div><dt>Marks</dt><dd>{profile?.marksPercent == null ? "Not provided" : `${profile.marksPercent}%`}</dd></div></dl>
        <button type="button" className="text-action" onClick={() => { setDraft(toFields(profile)); setMessage(undefined); }}>Edit academic details</button>
      </>}
      {message && <div className="feedback" data-tone={message.error ? "error" : "success"} role={message.error ? "alert" : "status"}>{message.text}</div>}
    </section>
    <section className="student-panel">
      <h2 className="text-lg font-bold">Academic documents</h2>
      <p className="mt-1 text-sm" id="document-guidance">Choose a PDF up to 8 MB. Your files stay in your private records.</p>
      <form className="my-3 grid gap-3" onSubmit={upload}>
        <label className="field-label">Choose a PDF<input className="field" type="file" name="document" accept=".pdf,application/pdf" aria-describedby="document-guidance" required disabled={uploading}/></label>
        <div><button className="button" disabled={uploading}>{uploading ? "Uploading…" : "Upload PDF"}</button></div>
        {uploading && <label className="field-label">{progress === 100 ? "Saving document…" : "Upload progress"}<progress max={100} value={progress}/></label>}
        {uploadStatus && <div className="feedback" data-tone={uploadStatus.error ? "error" : "success"} role={uploadStatus.error ? "alert" : "status"}>{uploadStatus.text}</div>}
      </form>
      <Files docs={profile?.documents ?? []}/>
    </section>
  </div>;
}
