"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Field, Select } from "@/features/crm/common";
import { call, local, readable, safeLink, value } from "./client";
import { Check, Data, Form, PageNav, Text, useRecords, type Run } from "./ui";

type Controls = { run: Run; revision: number; busy: boolean };
type Thread = { id: string; name: string; unread: number };
type Message = { id: string; kind: string; fromStudent: boolean; body: string; subject: string | null;
  createdAt: string; readAt: string | null; replyToId: string | null; resolvedAt: string | null; resource?: { title: string; sourceUrl: string } | null };
const options = (values: string[]) => values.map(id => ({ id, name: readable(id) }));

export function Conversations({ role, run, revision, busy }: Controls & { role: "student" | "counsellor" }) {
  const [picked, select] = useState<Thread>();
  const [filter, setFilter] = useState(false);
  const [query, setQuery] = useState("");
  const [bodySearch, setBodySearch] = useState("");
  const [poll, setPoll] = useState(0);
  const [threadPage, setThreadPage] = useState(1);
  const [messagePage, setMessagePage] = useState(1);
  const [answer, setAnswer] = useState<string>();
  useEffect(() => {
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") setPoll(value => value + 1); }, 25_000);
    return () => window.clearInterval(timer);
  }, []);
  const resources = useRecords<{ id: string; title: string }[]>("counsellor", role === "counsellor" ? "/resources" : undefined, revision);
  const threads = useRecords<Thread[]>(role, `/conversations?q=${encodeURIComponent(query)}&page=${threadPage}`, revision + poll);
  const messages = useRecords<Message[]>(role, picked ?
    `/conversations/${picked.id}?page=${messagePage}&questions=${filter ? "yes" : "no"}&q=${encodeURIComponent(bodySearch)}` : undefined, revision + poll);
  return <div className="crm-split">
    <section className="neet-panel"><h2>Assigned conversations</h2>
      <p>Private communication is available while an active counselling assignment is in place.</p>
      <label className="field-label my-3">Search conversations<input type="search" className="field" value={query} onChange={event => { setQuery(event.target.value); setThreadPage(1); }}/></label>
      <Data state={threads}>{rows => <>
        {rows.length ? <ul className="space-y-2">{rows.map(row => <li key={row.id}><button type="button" className="text-action" aria-pressed={picked?.id === row.id} onClick={() => {
          select(row); setMessagePage(1); setAnswer(undefined); setBodySearch("");
        }}>{row.name}{row.unread ? ` · ${row.unread} unread` : ""}</button></li>)}</ul> : <p>No active conversations.</p>}
        <PageNav current={threadPage} size={25} hasNext={rows.length === 25} onPage={setThreadPage}/>
      </>}</Data>
    </section>
    {picked && <section className="neet-panel"><h2>{picked.name}</h2>
      <div className="action-row my-3">
        <button className="button button-outline" type="button" aria-pressed={filter} onClick={() => { setFilter(!filter); setMessagePage(1); }}>Questions and answers only</button>
        <button type="button" className="text-action" disabled={busy} onClick={() => void run(() => call(role, `/conversations/${picked.id}/read`, "POST"), "Conversation marked as read.")}>Mark as read</button>
      </div>
      <label className="field-label">Search messages<input className="field" type="search" value={bodySearch} onChange={event => { setBodySearch(event.target.value); setMessagePage(1); }}/></label>
      <Data state={messages}>{rows => <>
        {!rows.length && <p>No messages in this view.</p>}
        <ol className="my-4 space-y-3">{[...rows].reverse().map(item => <li className="neet-disclosure" key={item.id}>
          <p><strong>{item.fromStudent === (role === "student") ? "You" : picked.name}</strong> · {local(item.createdAt)} · {readable(item.kind)}{item.resolvedAt && " · Resolved"}</p>
          {item.subject && <h3>{item.subject}</h3>}<p className="whitespace-pre-wrap break-words">{item.body}</p>
          {safeLink(item.resource?.sourceUrl) && <a className="text-action" href={safeLink(item.resource?.sourceUrl)}>{item.resource?.title}</a>}
          {item.replyToId && <p>{rows.find(row => row.id === item.replyToId)?.subject ?? "Reply to a private question"}</p>}
          {role === "counsellor" && item.kind === "QUESTION" && !item.resolvedAt && <button type="button" className="text-action" onClick={() => setAnswer(item.id)}>Answer question</button>}
          {role === "student" && item.kind === "QUESTION" && !item.resolvedAt && rows.some(row => row.replyToId === item.id) &&
            <button type="button" disabled={busy} className="text-action" onClick={() => void run(() => call("student", `/questions/${item.id}/resolve`, "POST"), "Question resolved.")}>Mark resolved</button>}
        </li>)}</ol>
        <PageNav current={messagePage} size={30} hasNext={rows.length === 30} onPage={setMessagePage}/>
      </>}</Data>
      <Form label={answer ? "Send private answer" : "Send to conversation"} busy={busy} save={async (form, requestKey) => {
        const kind = answer ? "ANSWER" : form.has("question") ? "QUESTION" : "MESSAGE";
        const result = await run(() => call(role, `/conversations/${picked.id}`, "POST", { requestKey, kind, body: value(form, "body"),
          subject: kind === "QUESTION" ? value(form, "subject") : undefined, replyToId: answer, resourceId: value(form, "resource") || undefined }), "Message sent.");
        if (result) { setMessagePage(1); setAnswer(undefined); }
        return result;
      }}>
        {role === "student" && <><Check name="question">Ask a private educational question</Check><Field name="subject" label="Question title (for questions only)" required={false}/></>}
        <Text name="body" label={answer ? "Private answer" : "Message"}/>
        {role === "counsellor" && <Select name="resource" label="Attach an approved resource (optional)" required={false}
          options={resources?.value?.map(item => ({ id: item.id, name: item.title })) ?? []}/>}
        {answer && <button type="button" className="text-action" onClick={() => setAnswer(undefined)}>Cancel answer</button>}
      </Form>
    </section>}
  </div>;
}

const categories = ["ACCOUNT", "ADMISSION", "DOCUMENT", "APPOINTMENT", "PACKAGE", "PAYMENT", "RECEIPT", "REFUND", "TECHNICAL", "PRIVACY", "SAFETY"];
const states = ["OPEN", "IN_PROGRESS", "AWAITING_STUDENT", "RESOLVED", "CLOSED"];
type Ticket = { id: string; subject: string; category: string; state: string; priority: string; assignedToId?: string | null; updatedAt: string };
type TicketDetail = Ticket & { replies: { id: string; body: string; internal?: boolean; fromStudent: boolean; createdAt: string }[] };

export function Support({ role, run, revision, busy }: Controls & { role: "student" | "admin" }) {
  const [picked, select] = useState<string>();
  const [current, setPage] = useState(1);
  const [replyPage, setReplyPage] = useState(1);
  const [filters, setFilters] = useState("");
  const tickets = useRecords<Ticket[]>(role, `/support?page=${current}&${filters}`, revision);
  const detail = useRecords<TicketDetail>(role, picked ? `/support/${picked}?page=${replyPage}` : undefined, revision);
  return <div className="crm-split">
    <section className="neet-panel"><h2>{role === "student" ? "My support tickets" : "Support queue"}</h2>
      <form className="space-y-3 my-3" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const query = new URLSearchParams();
        for (const key of ["state", "category", "q"]) if (value(form, key)) query.set(key, value(form, key));
        setFilters(query.toString()); setPage(1);
      }}><Field name="q" type="search" label="Search subject" required={false}/>
        <Select name="state" label="Status" required={false} options={options(states)}/>
        <Select name="category" label="Category" required={false} options={options(categories)}/>
        <button className="button button-outline">Filter tickets</button></form>
      <Data state={tickets}>{rows => <>
        {!rows.length && <p>No tickets match this view.</p>}
        <ul className="my-3 space-y-2">{rows.map(row => <li className="neet-disclosure" key={row.id}>
          <button className="text-action" type="button" aria-pressed={picked === row.id} onClick={() => { select(row.id); setReplyPage(1); }}>{row.subject}</button>
          <p>{readable(row.category)} · {readable(row.state)} · {readable(row.priority)}{role === "admin" && !row.assignedToId && " · Unassigned"}</p>
        </li>)}</ul><PageNav current={current} size={25} hasNext={rows.length === 25} onPage={setPage}/>
      </>}</Data>
      {role === "student" && <details className="neet-disclosure my-3"><summary>Create a ticket</summary>
        <p><Link href="/student/resources" className="text-action">Browse helpful resources</Link> or send a request directly.</p>
        <Form label="Send support request" busy={busy} save={form => run(async () => {
          const item = await call<{ id: string }>("student", "/support", "POST", { category: value(form, "category"), subject: value(form, "subject"), body: value(form, "body") });
          select(item.id); setReplyPage(1);
        }, "Support ticket created.")}>
          <Select name="category" label="Issue category" options={options(categories)}/><Field name="subject" label="Subject"/>
          <Text name="body" label="Describe your issue"/><p>Keep passwords, payment PINs and identity documents out of messages.</p>
        </Form></details>}
    </section>
    {picked && <section className="neet-panel"><Data state={detail}>{ticket => <>
      <h2>{ticket.subject}</h2><p className="break-words">Reference {ticket.id} · {readable(ticket.state)}</p>
      <ol className="my-4 space-y-3">{[...ticket.replies].reverse().map(reply => <li className="neet-disclosure" key={reply.id}>
        <strong>{reply.fromStudent ? "Student" : reply.internal ? "Internal staff note" : "Support team"}</strong><p>{local(reply.createdAt)}</p>
        <p className="whitespace-pre-wrap break-words">{reply.body}</p>
      </li>)}</ol>
      <PageNav current={replyPage} size={30} hasNext={ticket.replies.length === 30} onPage={setReplyPage}/>
      {ticket.state !== "CLOSED" && <Form label="Send reply" busy={busy} save={form => run(() => call(role, `/support/${ticket.id}/replies`, "POST", {
        body: value(form, "body"), internal: form.has("internal"),
      }), "Reply saved.")}><Text name="body" label="Reply"/>{role === "admin" && <Check name="internal">Internal note. Hidden from students.</Check>}</Form>}
      {role === "admin" && <Form key={ticket.state + ticket.priority} label="Update ticket" busy={busy} save={form => run(() => call("admin", `/support/${ticket.id}`, "PATCH", {
        state: value(form, "state"), priority: value(form, "priority"), assignToSelf: form.has("claim"),
      }), "Ticket updated.")}>
        <Select name="state" label="Status" value={ticket.state} options={options(states)}/>
        <Select name="priority" label="Priority" value={ticket.priority} options={options(["NORMAL", "HIGH", "URGENT"])}/>
        <Check name="claim">Assign to me</Check>
      </Form>}
    </>}</Data></section>}
  </div>;
}
