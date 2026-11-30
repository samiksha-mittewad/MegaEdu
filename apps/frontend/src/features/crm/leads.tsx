"use client";

import { useState } from "react";
import { ClipboardList } from "lucide-react";
import { ActionForm, Field, Filters, Message, Pager, Resource, Select, Table, counsellorOptions, display, fields, ist, leadStages, localDate, nextLead, text, useFilters, useResource, type Mutation, type OfficeOptions, type Page, type Portal } from "./common";

type Lead={id:string;name:string;email:string|null;phone:string;exam:string|null;message:string|null;status:string;source:string|null;followUpAt:string|null;createdAt:string;convertedStudentId:string|null;owner:{id:string;displayName:string}|null};
type Task={id:string;title:string;dueAt:string;completedAt:string|null;lead?:{id:string;name:string}};
type Detail=Lead&{crmTasks:Task[];activity:{id:string;action:string;createdAt:string}[]};
const contactKeys=["name","email","phone","exam","message"];
function ContactFields({lead}:{lead?:Lead}) {
  return <div className="form-grid">
    <Field name="name" label="Name" value={lead?.name}/><Field name="phone" label="Phone" type="tel" value={lead?.phone}/>
    <Field name="email" label="Email" type="email" value={lead?.email??undefined} required={false}/><Field name="exam" label="Entrance exam" value={lead?.exam??undefined} required={false}/>
    <label className="field-label sm:col-span-2">Enquiry details<textarea name="message" className="field" rows={3} maxLength={3000} defaultValue={lead?.message??""}/></label>
  </div>;
}
function LeadDetail({id,portal,revision,office,operation,onClose}:{id:string;portal:Portal;revision:number;office?:OfficeOptions;operation:Mutation;onClose:()=>void}) {
  const lead=useResource<Detail>(portal,"/leads/"+id,revision);
  const {send,busy}=operation;
  return <section className="neet-panel my-4" aria-label="Lead details">
    <header className="crm-toolbar"><h2>Lead record</h2><button className="button button-outline" onClick={onClose}>Close record</button></header>
    <Resource value={lead}>{row=><>
      <h3 className="font-bold">{row.name}</h3><p className="field-hint">{row.email||"Email unavailable"} · {row.phone} · {display(row.status)}</p>
      {row.message&&<p className="my-3 whitespace-pre-wrap">{row.message}</p>}
      <div className="action-row my-3">
        {nextLead[row.status]?.map(status=><button className="button button-outline" key={status} disabled={busy} onClick={()=>void send("/leads/"+id,"PATCH",{status},"Lead stage updated.")}>Move to {display(status)}</button>)}
        {portal==="admin"&&!row.convertedStudentId&&!!row.email&&["COUNSELLING","QUALIFIED","CONVERTED"].includes(row.status)&&<button className="button" disabled={busy} onClick={()=>void send("/leads/"+id+"/convert","POST",{},"Enquiry linked to the verified student.")}>Convert to student</button>}
        {portal==="admin"&&!row.convertedStudentId&&!!row.email&&["COUNSELLING","QUALIFIED","CONVERTED"].includes(row.status)&&<button className="button button-outline" disabled={busy} onClick={()=>{
          if (confirm("Send an account-link invitation to the email on this lead?")) void send("/leads/"+id+"/invite","POST",{},"Invitation emailed to the lead.");
        }}>Send student invitation</button>}
      </div>
      {portal==="admin"&&<details className="neet-disclosure my-3"><summary>Edit contact and ownership</summary>
        <ActionForm key={row.owner?.id??"unassigned"} busy={busy} submit="Save lead details" onSubmit={form=>send("/leads/"+id,"PATCH",{details:{...fields(form,contactKeys),email:text(form,"email")||null,exam:text(form,"exam")||null,message:text(form,"message")||null},ownerId:text(form,"ownerId")||null},"Lead updated.")}>
          <ContactFields lead={row}/><Select name="ownerId" label="Counsellor" options={counsellorOptions(office)} value={row.owner?.id} required={false}/>
        </ActionForm>
      </details>}
      <details open className="neet-disclosure my-3"><summary>Follow-ups</summary>
        <ActionForm busy={busy} submit="Schedule follow-up" onSubmit={form=>send("/leads/"+id+"/tasks","POST",{title:text(form,"title"),dueAt:ist(text(form,"due"))},"Follow-up scheduled.")}>
          <div className="form-grid"><Field name="title" label="Follow-up title"/><Field name="due" type="datetime-local" label="Due in India time"/></div>
        </ActionForm>
        <TaskTable items={row.crmTasks} operation={operation}/>
      </details>
      <details className="neet-disclosure"><summary>Recent activity</summary><ul className="space-y-2 my-2">{row.activity.map(item=><li key={item.id}>{display(item.action.replace(/^CRM_/,""))} · {localDate(item.createdAt)}</li>)}</ul>{!row.activity.length&&<p className="field-hint">No CRM activity recorded yet.</p>}</details>
    </>}</Resource>
  </section>;
}
export function Leads({portal,revision,office,operation}:{portal:Portal;revision:number;office?:OfficeOptions;operation:Mutation}) {
  const controls=useFilters();
  const [detail,setDetail]=useState<string>();
  const rows=useResource<Page<Lead>>(portal,"/leads?"+controls.params,revision);
  return <>
    <Filters controls={controls} statuses={leadStages} placeholder="Find a lead by name, email or phone"/>
    {portal==="admin"&&<details className="neet-panel my-4"><summary>Add a lead</summary>
      <ActionForm submit="Create lead" busy={operation.busy} onSubmit={form=>operation.send("/leads","POST",fields(form,contactKeys),"Lead created.")}><ContactFields/></ActionForm>
    </details>}
    {detail&&<LeadDetail id={detail} portal={portal} revision={revision} office={office} operation={operation} onClose={()=>setDetail(undefined)}/>}
    <Resource value={rows}>{data=><><Table name="Enquiries" head={["Enquiry","Stage","Counsellor","Next follow-up","Actions"]} rows={data.items.map(row=>({key:row.id,cells:[row.name,display(row.status),row.owner?.displayName??"Unassigned",localDate(row.followUpAt),<button key="open" className="text-action" onClick={()=>setDetail(row.id)} aria-label={`Open record for ${row.name}`}>Open record</button>]}))}/><Pager page={controls.page} go={controls.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </>;
}
function TaskTable({items,operation}:{items:Task[];operation:Mutation}) {
  return <Table name="Follow-ups" head={["Task","Due (IST)","Status","Actions"]} rows={items.map(row=>({key:row.id,cells:[<span key="title">{row.title}{row.lead&&<small className="block field-hint">{row.lead.name}</small>}</span>,localDate(row.dueAt),row.completedAt?"Completed":new Date(row.dueAt)<new Date()?"Overdue":"Open",<div className="space-y-1" key="status"><button disabled={operation.busy} className="text-action" onClick={()=>void operation.send("/tasks/"+row.id,"PATCH",{complete:!row.completedAt},row.completedAt?"Follow-up reopened.":"Follow-up completed.")}>{row.completedAt?"Reopen":"Mark complete"}</button>{!row.completedAt&&<details><summary>Reschedule</summary>
      <ActionForm submit="Change due time" busy={operation.busy} onSubmit={form=>operation.send("/tasks/"+row.id,"PATCH",{dueAt:ist(text(form,"due"))},"Follow-up rescheduled.")}><Field name="due" label="Due in India time" type="datetime-local"/></ActionForm>
    </details>}</div>]}))}/>;
}
export function FollowUps({portal,revision,operation}:{portal:Portal;revision:number;operation:Mutation}) {
  const [status,setStatus]=useState("");
  const [page,setPage]=useState(1);
  const tasks=useResource<Page<Task>>(portal,`/tasks?page=${page}${status?"&status="+status:""}`,revision);
  return <><label className="field-label max-w-xs">Follow-up queue<select className="field" value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option value="">Open</option><option value="overdue">Overdue</option><option value="completed">Completed</option></select></label>
    <Resource value={tasks}>{data=><><TaskTable items={data.items} operation={operation}/><Pager page={page} go={setPage} total={data.total} size={data.pageSize}/></>}</Resource>
    {!tasks.data&&!tasks.error&&<p className="field-hint flex gap-2"><ClipboardList size={16}/> Follow-ups come from the lead record.</p>}
  </>;
}
export { Message };
