"use client";

import { createContext, useContext, useState, useSyncExternalStore, type ReactNode } from "react";
import { defaults, type PredictionInput, type PredictionSession } from "./model";
import { useCatalogue } from "./catalogue";

function usePredictionState() {
  const [sessions, setSessions] = useState<PredictionSession[]>([]);
  const [activeId, select] = useState<string>();
  const [draft, setDraft] = useState<PredictionInput>(defaults);
  return { sessions, select, draft, setDraft, active: sessions.find(item => item.id === activeId), add(session: PredictionSession) {
    setSessions(current => [session, ...current].slice(0, 20));
    select(session.id);
  } };
}

const Sessions = createContext<ReturnType<typeof usePredictionState> | null>(null);
export function PredictionProvider({ children }: { children: ReactNode }) {
  const state = usePredictionState();
  return <Sessions.Provider value={state}>{children}</Sessions.Provider>;
}
export function usePredictions() {
  const state = useContext(Sessions);
  if (!state) throw new Error("PredictionProvider is required");
  return state;
}

const changed = "megas-neet-plan-change";
const empty: string[] = [];
const memory = new Map<string, string>();
const cache = new Map<string, { raw: string | null; version: string; ids: string[] }>();
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  window.addEventListener("storage", notify);
  return () => { window.removeEventListener(changed, notify); window.removeEventListener("storage", notify); };
}

export function usePlan(kind: "saved" | "compare" | "choices") {
  const { catalogue, findCollege } = useCatalogue();
  const key = "megas-neet-official-v1-" + kind;
  const get = () => {
    let raw = memory.get(key) ?? null;
    if (raw === null) {
      try { raw = localStorage.getItem(key); } catch {}
    }
    const previous = cache.get(key);
    if (previous?.raw === raw && previous.version === catalogue.version) return previous.ids;
    let ids = empty;
    try {
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) {
        ids = Array.from(new Set(parsed.filter((item): item is string => typeof item === "string" && Boolean(findCollege(item))))).slice(0, kind === "compare" ? 4 : 100);
      }
    } catch {}
    cache.set(key, { raw, version: catalogue.version, ids });
    return ids;
  };
  const ids = useSyncExternalStore(subscribe, get, () => empty);
  function update(next: string[]) {
    const raw = JSON.stringify(next);
    try { localStorage.setItem(key, raw); memory.delete(key); } catch { memory.set(key, raw); }
    window.dispatchEvent(new Event(changed));
  }
  function toggle(id: string) {
    const current = get();
    if (current.includes(id)) update(current.filter(item => item !== id));
    else if (kind !== "compare" || current.length < 4) update([...current, id]);
  }
  return { ids, update, toggle };
}
