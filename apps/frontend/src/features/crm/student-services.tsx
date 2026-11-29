"use client";

import { ActionForm, Field, Resource, Table, display, fields, ist, localDate, studentName, text, useResource, type Mutation, type Student } from "./common";

type ResourceEntry = { id: string; title: string; category: string; summary: string; sourceUrl: string; approvedAt: string | null };
type Deadline = { id: string; title: string; authority: string; sourceUrl: string; dueAt: string; publishedAt: string | null };

export function StudentPublications({ revision, operation }: { revision: number; operation: Mutation }) {
  const resources = useResource<ResourceEntry[]>("admin", "/student-services/resources", revision);
  const deadlines = useResource<Deadline[]>("admin", "/student-services/deadlines", revision);
  return <div className="crm-split">
    <section className="neet-panel"><h2>Student resource library</h2>
      <ActionForm submit="Add resource" busy={operation.busy} onSubmit={form => operation.send("/student-services/resources", "POST",
        { ...fields(form, ["title", "category", "summary", "sourceUrl"]), approved: form.has("approved") }, "Resource saved.")}>
        <Field name="title" label="Resource title"/><Field name="category" label="Category"/><Field name="sourceUrl" type="url" label="Source HTTPS URL"/>
        <label className="field-label">Summary<textarea className="field" name="summary" maxLength={2500} required/></label>
        <label className="neet-check"><input name="approved" type="checkbox"/> Approved for the student library</label>
      </ActionForm>
      <Resource value={resources}>{items => <Table name="Student resources" head={["Resource", "Category", "Status", "Action"]}
        rows={items.map(row => ({ key: row.id, cells: [row.title, row.category, row.approvedAt ? "Approved" : "Draft",
          <button key="approval" className="text-action" disabled={operation.busy} onClick={() => void operation.send(
            `/student-services/resources/${row.id}`, "PATCH", { approved: !row.approvedAt }, row.approvedAt ? "Resource withdrawn." : "Resource approved.",
          )}>{row.approvedAt ? "Withdraw" : "Approve and publish"}</button>,
        ] }))}/>}</Resource>
    </section>
    <section className="neet-panel"><h2>Official admission deadlines</h2>
      <p className="field-hint">Publish only deadlines that apply to the student portal audience. Upcoming deadlines are visible to all students. In-app reminders begin seven days before the deadline.</p>
      <ActionForm submit="Publish deadline" busy={operation.busy} onSubmit={form => operation.send("/student-services/deadlines", "POST",
        { ...fields(form, ["title", "authority", "sourceUrl"]), dueAt: ist(text(form, "dueAt")), verifiedSource: form.has("verified") }, "Official deadline published.")}>
        <Field name="title" label="Deadline title"/><Field name="authority" label="Issuing authority"/>
        <Field name="sourceUrl" type="url" label="Official HTTPS source"/><Field name="dueAt" type="datetime-local" label="Deadline (IST)"/>
        <label className="neet-check"><input name="verified" type="checkbox" required/> I verified this date with the issuing authority.</label>
      </ActionForm>
      <Resource value={deadlines}>{items => <Table name="Official deadlines" head={["Deadline", "Authority", "Due (IST)", "Action"]}
        rows={items.map(row => ({ key: row.id, cells: [row.title, row.authority, localDate(row.dueAt), row.publishedAt ?
          <button key="withdraw" className="text-action" disabled={operation.busy} onClick={() => {
            if (confirm("Withdraw this deadline and hide its reminders?")) void operation.send(`/student-services/deadlines/${row.id}`, "DELETE", undefined, "Deadline withdrawn.");
          }}>Withdraw</button> : "Withdrawn",
        ] }))}/>}</Resource>
    </section>
  </div>;
}

export function SharedChoiceLists({ revision }: { revision: number }) {
  type List = { id: string; name: string; student: Student; choices: { position: number; course: string | null; notes: string | null; college: { name: string } }[] };
  const lists = useResource<List[]>("counsellor", "/student-services/choices", revision);
  return <section className="neet-panel"><h2>Shared choice lists</h2>
    <Resource value={lists}>{items => items.length ? items.map(list => <details key={list.id} className="neet-disclosure my-3">
      <summary>{list.name} · {studentName(list.student)}</summary>
      <Table name={list.name} head={["Order", "College", "Course", "Student notes"]} rows={list.choices.map(choice => ({
        key: String(choice.position), cells: [choice.position + 1, choice.college.name, choice.course ?? "—", choice.notes ?? "—"],
      }))}/>
    </details>) : <p className="field-hint">No students currently share a choice list with you.</p>}</Resource>
  </section>;
}

export function DocumentChecklist({ revision, operation, studentPicker }: {
  revision: number; operation: Mutation; studentPicker: React.ReactNode;
}) {
  type Requirement = { id: string; title: string; instructions: string; dueAt: string | null; student: Student;
    documents: { id: string; status: string; originalName: string }[] };
  const items = useResource<Requirement[]>("admin", "/student-services/requirements", revision);
  return <section className="neet-panel my-4"><h2>Student document checklist</h2>
    <details className="neet-disclosure"><summary>Request a document</summary>
      <ActionForm submit="Send document request" busy={operation.busy} onSubmit={form => operation.send("/student-services/requirements", "POST",
        { ...fields(form, ["studentId", "title", "instructions"]), dueAt: text(form, "dueAt") ? ist(text(form, "dueAt")) : undefined }, "Document request sent.")}>
        {studentPicker}<Field name="title" label="Document title"/>
        <label className="field-label">Instructions for student<textarea className="field" name="instructions" maxLength={2500} required/></label>
        <Field name="dueAt" label="Due (IST)" type="datetime-local" required={false}/>
      </ActionForm>
    </details>
    <Resource value={items}>{requirements => <Table name="Document checklist requests" head={["Student", "Document", "Due (IST)", "Latest upload", "Action"]}
      rows={requirements.map(row => ({ key: row.id, cells: [studentName(row.student), row.title, localDate(row.dueAt),
        row.documents[0] ? <a key="file" className="text-action" href={`/api/v1/records/admin/documents/${row.documents[0].id}`}>{row.documents[0].originalName} · {display(row.documents[0].status)}</a> : "Awaiting upload",
        <button key="withdraw" className="text-action" disabled={operation.busy} onClick={() => {
          if (confirm("Withdraw this request? Uploaded documents will stay in the vault.")) void operation.send(
            `/student-services/requirements/${row.id}`, "DELETE", undefined, "Document request withdrawn.",
          );
        }}>Withdraw request</button>,
      ] }))}/>}</Resource>
  </section>;
}
