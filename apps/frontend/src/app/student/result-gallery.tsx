"use client";
import Image from "next/image";
import { useState } from "react";
import { BadgeCheck, GraduationCap, Search } from "lucide-react";

export type PublishedResult = {
  id: string; displayName: string; result: string; college: string;
  course: string; year: number; photoPath: string; isDemo?: boolean;
};

export function ResultGallery({ results }: { results: PublishedResult[] }) {
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [course, setCourse] = useState("");
  const visible = results.filter(item =>
    (!year || String(item.year) === year) &&
    (!course || item.course === course) &&
    [item.displayName, item.college, item.course, item.result].some(text => text.toLowerCase().includes(query.toLowerCase())),
  );
  const field = "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";
  if (!results.length) return <div className="student-panel py-10 text-center">
    <GraduationCap className="mx-auto mb-4 text-blue-600" size={36}/>
    <h2 className="text-xl font-bold">Student stories are on their way</h2>
    <p className="mx-auto mt-2 max-w-md">Approved photos and verified results will appear here after publication.</p>
  </div>;
  return <>
    {results.some(item => item.isDemo) && <div className="mb-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-900"><strong>Demo student showcase</strong><p className="mt-1">Demo names, scores and colleges are fictional. Portraits are AI-generated illustrations, not photographs of actual students.</p></div>}
    <div className="student-panel mb-5 flex flex-wrap items-end gap-3">
      <label className="min-w-0 flex-1 text-sm">Search students, colleges or results<span className="mt-1 flex items-center gap-2"><Search size={18}/><input className={field + " w-full"} value={query} onChange={event => setQuery(event.target.value)}/></span></label>
      <label className="text-sm">Admission year<select className={field + " mt-1 block"} value={year} onChange={event => setYear(event.target.value)}><option value="">All years</option>{Array.from(new Set(results.map(item => item.year))).sort((a, b) => b - a).map(value => <option key={value}>{value}</option>)}</select></label>
      <label className="text-sm">Course<select className={field + " mt-1 block max-w-full"} value={course} onChange={event => setCourse(event.target.value)}><option value="">All courses</option>{Array.from(new Set(results.map(item => item.course))).sort().map(value => <option key={value}>{value}</option>)}</select></label>
      <button className={field} onClick={() => { setQuery(""); setYear(""); setCourse(""); }}>Clear filters</button>
    </div>
    <p role="status" className="mb-3 text-sm text-slate-600">{visible.length} matching results</p>
    <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{visible.map(item => <article key={item.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      {/^\/results\/[\w-]+\.(jpg|jpeg|png|webp)$/i.test(item.photoPath)
        ? <Image src={item.photoPath} alt={item.isDemo ? `AI-generated illustrative portrait of ${item.displayName}` : item.displayName} width={480} height={360} className="aspect-[4/3] w-full object-cover"/>
        : <div className="flex aspect-[4/3] items-center justify-center bg-slate-50 text-slate-500"><GraduationCap size={48} aria-label="Portrait unavailable"/></div>}
      <div className="p-5"><div className="flex items-center justify-between gap-2 text-xs">{item.isDemo ? <span className="rounded-full bg-blue-50 px-3 py-1 font-semibold text-blue-700">Demo · fictional result</span> : <span className="flex items-center gap-1 text-green-700"><BadgeCheck size={15}/> Verified result</span>}<span>{item.year}</span></div>
        <h2 className="mt-3 text-xl font-bold">{item.displayName}</h2><p className="mt-2 text-2xl font-semibold text-blue-700">{item.result}</p>
        <p className="mt-4 font-semibold">{item.course}</p><p className="text-sm text-slate-600">{item.college}</p>
      </div>
    </article>)}</div>
    {!visible.length && <p className="student-panel">No results match these filters.</p>}
  </>;
}
