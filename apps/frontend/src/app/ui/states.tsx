import { Inbox } from "lucide-react";
import type { ReactNode } from "react";

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty-state"><Inbox aria-hidden="true" size={23}/><div><strong>{title}</strong>{children && <p>{children}</p>}</div></div>;
}

export function Skeleton({ label = "Loading", rows = 3 }: { label?: string; rows?: number }) {
  return <div className="skeleton" role="status" aria-label={label}><span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, index) => <div key={index} aria-hidden="true"/>)}
  </div>;
}
