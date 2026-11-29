"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { call, type Portal } from "./client";

export type Run = (work: () => Promise<unknown>, message: string) => Promise<boolean>;
export function useRecords<T>(portal: Portal, path: string | undefined, revision: number) {
  const [state, setState] = useState<{ key: string; value?: T; error?: string }>();
  const key = JSON.stringify([portal, path]);
  useEffect(() => {
    let current = true;
    if (path) call<T>(portal, path).then(value => { if (current) setState({ key, value }); })
      .catch((error: Error) => { if (current) setState({ key, error: error.message }); });
    return () => { current = false; };
  }, [portal, path, key, revision]);
  return state?.key === key ? state : undefined;
}

export function Data<T>({ state, children }: { state?: { value?: T; error?: string }; children: (value: T) => ReactNode }) {
  if (state?.error) return <p role="alert">{state.error}</p>;
  if (state?.value === undefined) return <p role="status">Loading…</p>;
  return children(state.value);
}
export function Form({ children, label, busy, save }: { children: ReactNode; label: string; busy: boolean; save: (form: FormData, key: string) => Promise<boolean> }) {
  const pending = useRef<{ value: string; key: string }>(null);
  return <form className="space-y-3 my-3" onSubmit={event => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = JSON.stringify([...data.entries()]);
    if (pending.current?.value !== value) pending.current = { value, key: crypto.randomUUID() };
    void save(data, pending.current.key).then(ok => { if (ok) { pending.current = null; form.reset(); } });
  }}>{children}<button className="button" type="submit" disabled={busy}>{label}</button></form>;
}
export function Text({ name, label, initial, required = true }: { name: string; label: string; initial?: string; required?: boolean }) {
  return <label className="field-label">{label}<textarea className="field" name={name} rows={4} required={required} maxLength={5000} defaultValue={initial}/></label>;
}
export function Check({ name, children, checked = false, required = false }: { name: string; children: ReactNode; checked?: boolean; required?: boolean }) {
  return <label className="neet-check"><input type="checkbox" name={name} defaultChecked={checked} required={required}/>{children}</label>;
}
export function PageNav({ current, size, hasNext, onPage }: { current: number; size: number; hasNext: boolean; onPage: (page: number) => void }) {
  if (current === 1 && !hasNext) return null;
  return <nav className="action-row my-3" aria-label={`Page navigation, ${size} per page`}>
    <button type="button" className="button button-outline" disabled={current === 1} onClick={() => onPage(current - 1)}>Previous</button><span>Page {current}</span>
    <button type="button" className="button button-outline" disabled={!hasNext} onClick={() => onPage(current + 1)}>Next</button>
  </nav>;
}
