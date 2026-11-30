"use client";
import { outcomeImage, revocableImage } from "@/features/public-site/image-path";
import Image from "next/image";
import { useRef, useState } from "react";
import { BadgeCheck, GraduationCap, Maximize2, X } from "lucide-react";

export type PublishedResult = {
  id: string; displayName: string; result: string; college: string;
  course: string; year: number | null; photoPath: string | null; isDemo?: boolean;
};

export function ResultGallery({ results }: { results: PublishedResult[] }) {
  const preview = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<PublishedResult>();
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [course, setCourse] = useState("");
  const visible = results.filter(item =>
    (!year || String(item.year) === year) &&
    (!course || item.course === course) &&
    [item.displayName, item.college, item.course, item.result].some(text => text.toLowerCase().includes(query.toLowerCase())),
  );
  if (!results.length) return <div className="student-panel py-10 text-center">
    <GraduationCap className="mx-auto mb-4 text-megas-blue" size={36} aria-hidden="true"/>
    <h2 className="text-xl font-bold">Student stories are on their way</h2>
    <p className="mx-auto mt-2 max-w-md">Approved photos and verified results will appear here after publication.</p>
  </div>;
  return <>
    <div className="student-panel directory-controls mb-5">
      <label className="field-label">Find a result<input className="field" type="search" placeholder="Student, college or result" value={query} onChange={event => setQuery(event.target.value)}/></label>
      <label className="field-label">Admission year<select className="field" value={year} onChange={event => setYear(event.target.value)}><option value="">All years</option>{Array.from(new Set(results.flatMap(item => item.year === null ? [] : [item.year]))).sort((a, b) => b - a).map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="field-label">Course<select className="field" value={course} onChange={event => setCourse(event.target.value)}><option value="">All courses</option>{Array.from(new Set(results.map(item => item.course).filter(Boolean))).sort().map(value => <option key={value}>{value}</option>)}</select></label>
      {(query || year || course) && <button className="button button-outline" onClick={() => { setQuery(""); setYear(""); setCourse(""); }}>Clear filters</button>}
    </div>
    <p role="status" className="mb-3 text-sm text-slate-600">{visible.length} matching results</p>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map(item => <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {outcomeImage(item.photoPath)
        ? <button type="button" className="gallery-photo" aria-label={`View portrait of ${item.displayName}`} onClick={() => { setSelected(item); preview.current?.showModal(); }}><Image unoptimized={revocableImage(item.photoPath)} src={item.photoPath} alt={item.isDemo ? `AI-generated illustrative portrait of ${item.displayName}` : item.displayName} width={480} height={360} sizes="(max-width: 600px) 92vw, (max-width: 1200px) 45vw, 320px" className="aspect-[4/3] w-full object-cover"/><span><Maximize2 size={17} aria-hidden="true"/></span></button>
        : null}
      <div className="p-5"><div className="flex items-center justify-between gap-2 text-xs">{item.isDemo ? <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">Demo · fictional result</span> : <span className="flex items-center gap-1 text-green-700"><BadgeCheck size={15}/> Verified result</span>}<span>{item.year}</span></div>
        <h2 className="mt-3 text-xl font-bold">{item.displayName}</h2><p className="mt-2 text-2xl font-semibold text-blue-700">{item.result}</p>
        <p className="mt-4 font-semibold">{item.course}</p><p className="text-sm text-slate-600">{item.college}</p>
      </div>
    </article>)}</div>
    <dialog className="confirm-dialog portrait-dialog" ref={preview} aria-label={selected ? `Portrait of ${selected.displayName}` : "Student portrait"}>
      <div className="drawer-top"><strong>{selected?.displayName}</strong><button type="button" className="icon-button" aria-label="Close portrait" onClick={() => preview.current?.close()}><X size={20} aria-hidden="true"/></button></div>
      {selected && outcomeImage(selected.photoPath) && <Image unoptimized={revocableImage(selected.photoPath)} src={selected.photoPath} alt={`Portrait of ${selected.displayName}`} width={640} height={640} sizes="(max-width: 640px) 92vw, 560px"/>}
    </dialog>
    {!visible.length && <p className="student-panel">No results match these filters.</p>}
  </>;
}
