"use client";
import { useEffect, useState } from "react";

const tasks = [
  "List the courses and branches I’m interested in",
  "Note my preferred locations and college budget",
  "Keep available exam scores and academic records ready",
  "Write down questions for my counsellor",
];

export function PreparationChecklist({ account }: { account: string }) {
  const [checked, setChecked] = useState<number[]>([]);
  const [ready, setReady] = useState(false);
  const [saved, setSaved] = useState(true);
  const key = "megas-preparation:" + account;
  useEffect(() => {
    // Browser storage is available after hydration. Keep the server and initial client renders identical.
    let entries: number[] = [];
    let available = true;
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
      entries = Array.isArray(stored) ? [...new Set(stored.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < tasks.length))] : [];
    } catch { available = false; }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Hydrate from an external browser store.
    setChecked(entries);
    setSaved(available);
    setReady(true);
  }, [key]);
  function toggle(index: number) {
    const next = checked.includes(index) ? checked.filter(n => n !== index) : [...checked, index];
    setChecked(next);
    try { localStorage.setItem(key, JSON.stringify(next)); setSaved(true); }
    catch { setSaved(false); }
  }
  return <section className="student-panel student-checklist">
    <div className="student-checklist-head"><div><h3>Prepare for your counselling session</h3><p>A personal checklist to help you get started.</p></div><span aria-live="polite">{checked.length} of {tasks.length} ready</span></div>
    <div className="student-checklist-items">{tasks.map((task, index) => <label key={task}><input type="checkbox" disabled={!ready} checked={checked.includes(index)} onChange={() => toggle(index)}/><span>{task}</span></label>)}</div>
    <small>{saved ? "Progress is saved in this browser for your account." : "Browser storage is unavailable. Progress will last for this visit."}</small>
  </section>;
}
