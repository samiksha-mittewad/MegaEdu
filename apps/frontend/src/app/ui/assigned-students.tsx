"use client";

import { useState } from "react";
import { EmptyState } from "./states";

type Assignment = { id: string; student: { firstName: string; lastName: string | null; profileCompletion: number } };

export function AssignedStudents({ assignments }: { assignments: Assignment[] }) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const visible = assignments.filter(({ student }) => `${student.firstName} ${student.lastName ?? ""}`.toLowerCase().includes(search));
  return <section className="student-panel counsellor-panel">
    <h2 className="text-lg font-bold">Assigned students</h2>
    {assignments.length ? <>
      <label className="field-label my-3 max-w-sm">Find an assigned student<input type="search" className="field" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search by name"/></label>
      <p className="field-hint mb-3" role="status">{visible.length} of {assignments.length} active assignments</p>
      {visible.length ? <ul className="counsellor-list">{visible.map(({ id, student }) => {
        const name = [student.firstName, student.lastName].filter(Boolean).join(" ");
        return <li key={id}><div><strong>{name}</strong><br/><small>Profile {student.profileCompletion}% complete</small></div><progress aria-label={`Profile completion for ${name}`} max={100} value={student.profileCompletion}/></li>;
      })}</ul> : <EmptyState title="No matching students">Try a different name.</EmptyState>}
    </> : <div className="mt-3"><EmptyState title="No active assignments">Students will appear here when they’re assigned to you.</EmptyState></div>}
  </section>;
}
