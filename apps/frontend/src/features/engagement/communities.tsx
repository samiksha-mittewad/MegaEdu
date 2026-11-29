"use client";

import { useState } from "react";
import { Field, Select } from "@/features/crm/common";
import { call, local, readable, value, type Group, type Member, type Person, type Post } from "./client";
import { Check, Data, Form, PageNav, Text, useRecords, type Run } from "./ui";

type Controls = { revision: number; run: Run; busy: boolean };
const options = (values: string[]) => values.map(id => ({ id, name: readable(id) }));
const reasons = options(["PRIVACY", "HARASSMENT", "SPAM", "MISINFORMATION", "OTHER"]);

export function CommunityAdmin({ revision, run, busy }: Controls) {
  const groups = useRecords<Group[]>("admin", "/communities", revision);
  const [picked, setPicked] = useState<Group>();
  const [editing, setEditing] = useState<Group>();
  const [memberPage, setMemberPage] = useState(1);
  const members = useRecords<Member[]>("admin", picked ? `/communities/${picked.id}/members?page=${memberPage}` : undefined, revision);
  const [search, setSearch] = useState("");
  const [students, setStudents] = useState<Person[]>([]);
  return <div className="crm-split">
    <section className="neet-panel"><h2>Community directory</h2>
      <button type="button" className="button button-outline my-2" onClick={() => setEditing(undefined)}>New community</button>
      <Data state={groups}>{rows => <ul className="space-y-3">{rows.map(group => <li className="neet-disclosure" key={group.id}>
        <h3>{group.name}</h3><p>{readable(group.accessLevel)} · {group.active ? "Active" : "Archived"}</p>
        <div className="action-row"><button type="button" className="text-action" onClick={() => setEditing(group)}>Edit</button>
          <button type="button" className="text-action" onClick={() => { setPicked(group); setMemberPage(1); }}>Manage members</button></div>
      </li>)}</ul>}</Data>
      {picked && <div className="my-4"><h3>{picked.name} membership</h3>
        <form className="action-row my-3" onSubmit={event => {
          event.preventDefault();
          void run(async () => {
            const response = await fetch("/api/v1/admin/commercial/students?q=" + encodeURIComponent(search), { cache: "no-store" });
            if (!response.ok) throw new Error("Couldn’t load students.");
            setStudents(await response.json());
          }, "Student search complete.");
        }}><label className="field-label">Find a student<input className="field" value={search} onChange={event => setSearch(event.target.value)}/></label>
          <button className="button button-outline">Search students</button></form>
        {!!students.length && <Form label="Save membership decision" busy={busy} save={form => run(() => call("admin", `/communities/${picked.id}/members`, "PUT", {
          studentId: value(form, "studentId"), state: value(form, "state"),
        }), "Membership updated.")}><Select name="studentId" label="Student" options={students.map(person => ({ id: person.id, name: [person.firstName, person.lastName].filter(Boolean).join(" ") }))}/>
          <Select name="state" label="Decision" options={options(["INVITED", "ACTIVE", "REJECTED", "SUSPENDED", "LEFT"])}/></Form>}
        <Data state={members}>{rows => <><ul className="space-y-2">{rows.map(item => <li key={item.id} className="neet-disclosure">
          <p>{item.student.firstName} {item.student.lastName} · {readable(item.state)}</p><div className="action-row">
            {["ACTIVE", "REJECTED", "SUSPENDED", "LEFT"].filter(state => state !== item.state).map(state => <button className="text-action" type="button" key={state} disabled={busy} onClick={() =>
              void run(() => call("admin", `/communities/${picked.id}/members`, "PUT", { studentId: item.studentId, state }), "Membership updated.")}>{readable(state)}</button>)}
          </div></li>)}</ul>{!rows.length && <p>No membership records yet.</p>}
          <PageNav current={memberPage} size={30} hasNext={rows.length === 30} onPage={setMemberPage}/></>}</Data>
      </div>}
    </section>
    <section className="neet-panel"><h2>{editing ? "Edit community" : "Create community"}</h2>
      <Form key={editing?.id ?? "new"} label="Save community" busy={busy} save={form => run(() => call("admin", "/communities", "PUT", {
        name: value(form, "name"), slug: value(form, "slug"), category: value(form, "category"), description: value(form, "description"),
        guidelines: value(form, "guidelines"), accessLevel: value(form, "accessLevel"), active: form.has("active"),
        discovery: form.has("discovery"), admissionYear: Number(value(form, "year")) || null, requiredPlanId: value(form, "packageId") || null,
      }), "Community saved.")}>
        <Field name="name" label="Community name" value={editing?.name}/>
        <label className="field-label">URL slug<input name="slug" required readOnly={!!editing} className="field" defaultValue={editing?.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*"/></label>
        <Field name="category" label="Category" value={editing?.category}/><Text name="description" label="Discovery description" initial={editing?.description}/>
        <Text name="guidelines" label="Approved community guidelines" initial={editing?.guidelines}/>
        <Select name="accessLevel" label="Membership policy" value={editing?.accessLevel} options={options(["OPEN", "APPROVAL", "INVITE"])}/>
        <Field name="year" type="number" min={2000} max={2100} label="Admission year (optional)" required={false} value={editing?.admissionYear?.toString()}/>
        <Field name="packageId" label="Required commercial package ID (optional)" value={editing?.requiredPlanId ?? ""} required={false}/>
        <Check name="active" checked={editing?.active ?? true}>Community is active</Check>
        <Check name="discovery" checked={editing?.discovery}>Show approved description in public discovery</Check>
      </Form>
    </section>
  </div>;
}

export function StudentCommunities({ revision, run, busy }: Controls) {
  const groups = useRecords<Group[]>("student", "/communities", revision);
  const own = useRecords<Post[]>("student", "/posts/mine", revision);
  const [picked, select] = useState<string>();
  const [current, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [accepted, setAccepted] = useState(false);
  const group = groups?.value?.find(item => item.id === picked);
  const feed = useRecords<Post[]>("student", group?.membership === "ACTIVE" && group.eligible ?
    `/communities/${picked}/posts?page=${current}&q=${encodeURIComponent(query)}&accepted=${accepted ? "yes" : "no"}` : undefined, revision);
  return <div className="crm-split">
    <section className="neet-panel"><h2>Discover communities</h2><Data state={groups}>{items => items.length ? <ul className="space-y-3">{items.map(item =>
      <li className="neet-disclosure" key={item.id}><button type="button" className="text-action" aria-pressed={picked === item.id} onClick={() => {
        select(item.id); setPage(1); setQuery(""); setAccepted(false);
      }}>{item.name}</button><p>{item.category} · {item.membership ? readable(item.membership) : readable(item.accessLevel)}</p><p>{item.description}</p></li>)}</ul>
      : <p>No communities match your account yet.</p>}</Data>
      <h3 className="my-3">My submitted posts</h3><Data state={own}>{rows => rows.length ? <ul className="space-y-3">{rows.map(row =>
        <li key={row.id}><strong>{row.title}</strong><p>{readable(row.moderationState ?? "pending")}</p>
          {["PENDING", "APPROVED"].includes(row.moderationState ?? "") && <button className="text-action" type="button" disabled={busy} onClick={() => {
            if (confirm("Withdraw this post?")) void run(() => call("student", `/posts/${row.id}/withdraw`, "PATCH", {}), "Post withdrawn.");
          }}>Withdraw post</button>}</li>)}</ul> : <p>No submissions yet.</p>}</Data>
    </section>
    {group && <section className="neet-panel" key={group.id}><h2>{group.name}</h2><details className="neet-disclosure my-3"><summary>Community guidelines</summary>
      <p className="whitespace-pre-wrap break-words">{group.guidelines || "Follow the consultancy’s community rules. Keep private details out of posts."}</p></details>
      {group.membership === "ACTIVE" && group.eligible ? <>
        <div className="action-row my-3"><button type="button" className="text-action" disabled={busy} onClick={() => {
          if (confirm("Leave this community?")) void run(() => call("student", `/communities/${group.id}/membership`, "PUT", { join: false }), "Membership ended.");
        }}>Leave community</button></div>
        <details className="neet-disclosure"><summary>Submit a post or group question</summary>
          <Form busy={busy} label="Send for moderation" save={(form, requestKey) => run(() => call("student", `/communities/${group.id}/posts`, "POST", {
            requestKey, title: value(form, "title"), content: value(form, "body"), kind: value(form, "kind"),
          }), "Post sent for moderation.")}>
            <Select name="kind" label="Post type" options={options(["DISCUSSION", "QUESTION"])}/><Field name="title" label="Title"/>
            <Text name="body" label="Post text"/><p>Keep contact details, scores, private documents and student identities out of group discussions.</p>
          </Form>
        </details>
        <label className="field-label my-3">Search approved posts<input type="search" className="field" value={query} onChange={event => { setQuery(event.target.value); setPage(1); }}/></label>
        <label className="neet-check my-3"><input type="checkbox" checked={accepted} onChange={event => { setAccepted(event.target.checked); setPage(1); }}/>
          Show only questions with accepted answers</label>
        <Data state={feed}>{rows => <>
          {rows.length ? rows.map(row => <Discussion key={row.id} row={row} run={run} busy={busy}/>) : <p>No approved posts in this view.</p>}
          <PageNav current={current} size={20} hasNext={rows.length === 20} onPage={setPage}/>
        </>}</Data>
      </> : group.eligible && !["PENDING", "SUSPENDED", "REJECTED"].includes(group.membership ?? "") ?
        <Form label={group.accessLevel === "APPROVAL" ? "Request access" : "Join community"} busy={busy} save={form => run(() => call("student",
          `/communities/${group.id}/membership`, "PUT", { join: true, acknowledged: form.has("confirmed") }), "Membership request saved.")}>
          <Check name="confirmed" required>I acknowledge the community guidelines.</Check></Form>
        : <p>{group.eligible ? `Membership status: ${readable(group.membership ?? "unavailable")}` : "This group has eligibility requirements that your current profile or agreement does not meet."}</p>}
    </section>}
  </div>;
}

function Discussion({ row, run, busy }: { row: Post; run: Run; busy: boolean }) {
  const [parent, setParent] = useState<string>();
  const [report, setReport] = useState<string>();
  const commentBlock = (comment: NonNullable<Post["comments"]>[number]) => <div key={comment.id} className="neet-disclosure my-2">
    <p><strong>{comment.role === "ADMIN" ? "Consultancy staff" : "Student"}</strong>{comment.accepted && " · Accepted answer"}</p>
    <p className="whitespace-pre-wrap break-words">{comment.body}</p><div className="action-row">
      {!comment.parentId && <button type="button" className="text-action" onClick={() => setParent(comment.id)}>Reply</button>}
      <button type="button" className="text-action" onClick={() => setReport(comment.id)}>Report comment</button>
      {comment.mine && comment.role === "STUDENT" && <button type="button" disabled={busy} className="text-action" onClick={() => {
        if (confirm("Withdraw your comment?")) void run(() => call("student", `/comments/${comment.id}`, "PATCH", { action: "withdraw" }), "Comment withdrawn.");
      }}>Withdraw comment</button>}
      {row.mine && row.kind === "QUESTION" && comment.role === "ADMIN" && !comment.accepted && <button type="button" className="text-action" disabled={busy}
        onClick={() => void run(() => call("student", `/posts/${row.id}/accept`, "PATCH", { commentId: comment.id }), "Answer accepted.")}>Accept answer</button>}
    </div>
    {comment.mine && comment.role === "STUDENT" && <details className="my-2"><summary>Edit comment</summary>
      <Form busy={busy} label="Send edited comment for review" save={form => run(() => call("student", `/comments/${comment.id}`, "PATCH", {
        action: "edit", body: value(form, "body"),
      }), "Edited comment sent for moderation.")}><Text name="body" label="Updated comment" initial={comment.body}/></Form>
    </details>}</div>;
  return <article className="neet-disclosure my-4">
    <p>{row.pinned ? "Pinned · " : ""}{readable(row.kind)} · {local(row.publishedAt)}</p><h3>{row.title}</h3>
    <p className="whitespace-pre-wrap break-words">{row.content}</p>
    <button type="button" className="text-action" onClick={() => setReport("post")}>Report post</button>
    {report && <Form busy={busy} label="Send report" save={async form => {
      const saved = await run(() => call("student", `/posts/${row.id}/report`, "POST", { commentId: report === "post" ? undefined : report, reason: value(form, "reason") }), "Report received.");
      if (saved) setReport(undefined);
      return saved;
    }}><Select name="reason" label="Reason" options={reasons}/></Form>}
    {row.comments?.filter(comment => !comment.parentId).map(comment => <div key={comment.id}>
      {commentBlock(comment)}
      <div className="ml-4">{row.comments?.filter(reply => reply.parentId === comment.id).map(commentBlock)}</div>
    </div>)}
    <Form busy={busy} label={parent ? "Submit threaded reply" : "Submit comment"} save={async form => {
      const saved = await run(() => call("student", `/posts/${row.id}/comments`, "POST", { body: value(form, "body"), parentId: parent }), "Comment sent for moderation.");
      if (saved) setParent(undefined);
      return saved;
    }}><Text name="body" label={parent ? "Reply to comment" : "Add a comment"}/>
      {parent && <button type="button" className="text-action" onClick={() => setParent(undefined)}>Cancel threaded reply</button>}</Form>
  </article>;
}

export function Moderation({ revision, run, busy }: Controls) {
  type Queue = { posts: Post[]; comments: { id: string; body: string; post: { title: string } }[];
    reports: { id: string; reason: string; post: { title: string; content: string }; comment?: { body: string } | null }[] };
  const [current, setPage] = useState(1);
  const [qPage, setQPage] = useState(1);
  const queue = useRecords<Queue>("admin", "/moderation?page=" + current, revision);
  const questions = useRecords<Post[]>("admin", "/questions?page=" + qPage, revision);
  function moderate(kind: string, id: string, action: string) {
    void run(() => call("admin", `/moderation/${kind}/${id}`, "PATCH", { action }), "Moderation decision recorded.");
  }
  const buttons = (kind: string, key: string, actions: string[]) => <div className="action-row">{actions.map(action =>
    <button type="button" key={action} disabled={busy} className="text-action" onClick={() => moderate(kind, key, action)}>{readable(action)}</button>)}</div>;
  return <div className="crm-split">
    <section className="neet-panel"><h2>Moderation queue</h2><Data state={queue}>{rows => <>
      {!rows.posts.length && !rows.comments.length && !rows.reports.length && <p>No items awaiting review.</p>}
      {rows.posts.map(item => <article className="neet-disclosure my-3" key={item.id}><p>{item.community?.name} · {readable(item.kind)}</p>
        <h3>{item.title}</h3><p className="whitespace-pre-wrap break-words">{item.content}</p>{buttons("post", item.id, ["approve", "hide"] )}</article>)}
      {rows.comments.map(item => <article className="neet-disclosure my-3" key={item.id}><h3>Comment on {item.post.title}</h3>
        <p className="whitespace-pre-wrap break-words">{item.body}</p>{buttons("comment", item.id, ["approve", "hide"])}</article>)}
      {rows.reports.map(item => <article className="neet-disclosure my-3" key={item.id}><h3>Report on {item.post.title}</h3><p>{readable(item.reason)}</p>
        <p className="whitespace-pre-wrap break-words">{item.comment?.body ?? item.post.content}</p>{buttons("report", item.id, ["dismiss", "remove"])}</article>)}
      <PageNav current={current} size={30} hasNext={[rows.posts, rows.comments, rows.reports].some(list => list.length === 30)} onPage={setPage}/>
    </>}</Data></section>
    <section className="neet-panel"><h2>Approved educational questions</h2><Data state={questions}>{items => <>
      {!items.length && <p>No approved questions yet.</p>}
      {items.map(item => <details className="neet-disclosure my-3" key={item.id}><summary>{item.title} · {item._count?.comments ?? 0} staff answers</summary>
        <p className="whitespace-pre-wrap break-words">{item.content}</p>
        {buttons("post", item.id, [item.pinned ? "unpin" : "pin", "hide"])}
        <Form busy={busy} label="Publish staff answer" save={form => run(() => call("admin", `/posts/${item.id}/answer`, "POST", {
          body: value(form, "body"), source: value(form, "source") || undefined,
        }), "Staff answer published.")}><Text name="body" label="Answer"/><Field name="source" type="url" label="Official HTTPS source (optional)" required={false}/></Form>
      </details>)}
      <PageNav current={qPage} size={25} hasNext={items.length === 25} onPage={setQPage}/>
    </>}</Data></section>
  </div>;
}
