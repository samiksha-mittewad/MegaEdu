"use client";

import { useState } from "react";
import { BarChart3, CalendarDays, ClipboardList, Download, FileCheck2, GraduationCap, Users } from "lucide-react";
import { FollowUps, Leads } from "./leads";
import { SharedChoiceLists, StudentPublications } from "./student-services";
import { Applications, Appointments, Catalogue, Documents, Students } from "./records";
import { ActionForm, Field, Filters, Message, Pager, Resource, Select, Table, display, fields, localDate, text, useFilters, useMutation, useResource, type Mutation, type OfficeOptions, type Page, type Portal } from "./common";
import "./crm.css";

type Count={status:string;_count:{_all:number}};
type Overview={totalLeads:number;stages:Count[];applications:Count[];openFollowUps:number;overdue:number;appointments:number;students:number;documents:number;
  workload:{id:string;displayName:string;_count:{assignments:number;leads:number;crmMeetings:number}}[]};
type Staff={id:string;name:string;email:string;role:string;staffDisabledAt:string|null};
const adminTabs = ["Overview", "Leads", "Students", "Applications", "Follow-ups", "Appointments", "Documents"];
const secondaryTabs = ["Admissions", "Staff", "Catalogue", "Student publications", "Activity"];
const tabLabels: Record<string, string> = {
  Leads: "Enquiries", Applications: "Admission applications", Admissions: "Confirmed admissions",
  Staff: "Team settings", Catalogue: "Colleges and courses", "Student publications": "Student resources and deadlines",
};
const counsellorTabs=["Leads","Follow-ups","Students","Applications","Appointments","Shared choice lists"];
type Tab=typeof adminTabs[number];
function encodeCsv(value:string|number) {
  const raw=String(value);
  return '"'+(/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw)?"'"+raw:raw).replaceAll('"','""')+'"';
}
function exportCsv(rows:(string|number)[][]) {
  const blob=new Blob([rows.map(row=>row.map(encodeCsv).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
  const url=URL.createObjectURL(blob);const anchor=document.createElement("a");
  anchor.href=url;anchor.download="megas-crm-overview.csv";anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function OverviewPanel({revision}:{revision:number}) {
  const resource=useResource<Overview>("admin","/overview",revision);
  return <Resource value={resource}>{data=>{
    const confirmed=data.applications.find(row=>row.status==="CONFIRMED")?._count._all??0;
    const metrics=[
      {name:"Total leads",value:data.totalLeads,icon:BarChart3},{name:"Student profiles",value:data.students,icon:Users},
      {name:"Open follow-ups",value:data.openFollowUps,icon:ClipboardList},{name:"Overdue follow-ups",value:data.overdue,icon:ClipboardList},
      {name:"Upcoming appointments",value:data.appointments,icon:CalendarDays},{name:"Documents to review",value:data.documents,icon:FileCheck2},
      {name:"Confirmed admissions",value:confirmed,icon:GraduationCap},
    ];
    const rows:(string|number)[][]=[["Area","Metric","Count"],...metrics.map(metric=>["Overview",metric.name,metric.value]),...data.stages.map(row=>["Lead pipeline",display(row.status),row._count._all]),...data.applications.map(row=>["Applications",display(row.status),row._count._all])];
    return <>
      <div className="crm-toolbar"><h2>Business overview</h2><button className="button button-outline" onClick={()=>exportCsv(rows)}><Download size={16} aria-hidden="true"/> Export aggregate report</button></div>
      <div className="admin-metric-grid my-4">{metrics.map(({name,value,icon:Icon})=><article key={name}><Icon size={20} aria-hidden="true" className="text-megas-blue"/><h3>{name}</h3><strong>{value.toLocaleString("en-IN")}</strong></article>)}</div>
      <div className="crm-split my-4">{([[ "Lead pipeline",data.stages],["Application pipeline",data.applications]] as const).map(([title,counts])=><section className="neet-panel" key={title}><h2>{title}</h2>
        {counts.length?<ul className="crm-bars">{counts.map(row=><li key={row.status}><span>{display(row.status)}</span><progress max={Math.max(...counts.map(item=>item._count._all))} value={row._count._all} aria-hidden="true"/><strong>{row._count._all}</strong></li>)}</ul>:<p className="field-hint mt-3">No records yet.</p>}
      </section>)}</div>
      <section className="neet-panel"><h2>Counsellor workload</h2><Table name="Counsellor workload" head={["Counsellor","Active students","Open leads","Upcoming appointments"]} rows={data.workload.map(row=>({key:row.id,cells:[row.displayName,row._count.assignments,row._count.leads,row._count.crmMeetings]}))}/></section>
    </>;
  }}</Resource>;
}
function Team({revision,operation,superAdmin}:{revision:number;operation:Mutation;superAdmin:boolean}) {
  const controls=useFilters();
  const resource=useResource<Page<Staff>>("admin","/staff?"+controls.params,revision);
  return <>
    {superAdmin&&<details className="neet-panel mb-4"><summary>Provision a staff account</summary>
      <p className="field-hint mt-2">Use an approved, staff-controlled work mailbox. Ask the staff member to set a password through staff password recovery.</p>
      <ActionForm submit="Create staff account" busy={operation.busy} onSubmit={form=>operation.send("/staff","POST",{...fields(form,["name","email","role"]),verifiedWorkMailbox:form.has("verified")},"Staff account created. Use staff password recovery to set the password.")}>
        <div className="form-grid"><Field name="name" label="Staff name"/><Field type="email" name="email" label="Work email"/><Select name="role" label="Role" options={[{id:"COUNSELLOR",name:"Counsellor"},{id:"ADMIN",name:"Administrator"}]}/></div>
        <label className="neet-check"><input type="checkbox" name="verified" required/>I verified that this mailbox belongs to the staff member.</label>
      </ActionForm>
    </details>}
    <Filters controls={controls} placeholder="Search staff by name or email"/><Resource value={resource}>{data=><>
      <Table name="Staff access" head={["Staff","Work email","Role","Access","Manage"]} rows={data.items.map(row=>({key:row.id,cells:[
        row.name,row.email,display(row.role),row.staffDisabledAt?"Suspended":"Active",
        superAdmin&&row.role!=="SUPER_ADMIN"?<details key="manage"><summary>Manage access</summary><p className="field-hint">Role changes and suspension end all sessions. Removing counsellor access releases active work and cancels upcoming CRM meetings.</p>
          <ActionForm busy={operation.busy} submit="Apply staff access" onSubmit={form=>operation.send("/staff/"+row.id,"PATCH",{role:text(form,"role"),active:text(form,"active")==="yes"},"Staff access updated.")}>
            <Select name="role" label="Role" value={row.role} options={[{id:"COUNSELLOR",name:"Counsellor"},{id:"ADMIN",name:"Administrator"}]}/><Select name="active" label="Account access" value={row.staffDisabledAt?"no":"yes"} options={[{id:"yes",name:"Active"},{id:"no",name:"Suspended"}]}/>
          </ActionForm></details>:"—",
      ]}))}/><Pager page={controls.page} go={controls.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </>;
}
function Activity({revision}:{revision:number}) {
  const [page,setPage]=useState(1);
  const resource=useResource<Page<{id:string;action:string;createdAt:string;resourceType:string;resourceId:string|null;actor:{name:string}|null}>>("admin","/activity?page="+page,revision);
  return <Resource value={resource}>{data=><><Table name="CRM activity log" head={["Action","Changed by","Record type","Reference","Time (IST)"]} rows={data.items.map(row=>({key:row.id,cells:[display(row.action.replace(/^CRM_/,"")),row.actor?.name??"Former account",row.resourceType,row.resourceId??"—",localDate(row.createdAt)]}))}/><Pager page={page} go={setPage} total={data.total} size={data.pageSize}/></>}</Resource>;
}
export function CrmWorkspace({portal,superAdmin=false,initialView}:{portal:Exclude<Portal,"student">;superAdmin?:boolean;initialView?:Tab}) {
  const [view,setView]=useState<Tab>(initialView ?? (portal === "admin" ? "Overview" : "Leads"));
  const [revision,setRevision]=useState(0);
  const refresh=()=>setRevision(value=>value+1);
  const operation=useMutation(portal,refresh);
  const viewButton = (tab: Tab) => <button key={tab} type="button" aria-current={view === tab ? "page" : undefined} onClick={() => setView(tab)}>{tabLabels[tab] ?? tab}</button>;
  return <section className="crm-workspace">
    <div className="crm-toolbar"><header><h1>{portal==="admin"?"Admissions CRM":"My counselling queue"}</h1><p className="text-megas-muted">{portal==="admin"?"Manage enquiries, student applications and team operations.":"Review your assigned enquiries, students and appointments."}</p></header><button className="button button-outline" onClick={refresh}>Refresh data</button></div>
    <nav className="neet-tabs my-4" aria-label="CRM sections">{(portal === "admin" ? adminTabs : counsellorTabs).map(viewButton)}</nav>
    {portal === "admin" && <details className="neet-disclosure mb-4" open={secondaryTabs.includes(view) || undefined}>
      <summary>More tools and settings</summary><nav className="neet-tabs my-2" aria-label="Additional office tools">{secondaryTabs.map(viewButton)}</nav>
    </details>}
    <Message notice={operation.notice}/>
    {portal==="admin"?<AdminView view={view} revision={revision} operation={operation} superAdmin={superAdmin}/>:<CrmView view={view} revision={revision} operation={operation} portal={portal}/>}
  </section>;
}
function AdminView({view,revision,operation,superAdmin}:{view:Tab;revision:number;operation:Mutation;superAdmin:boolean}) {
  const options=useResource<OfficeOptions>("admin","/options",revision);
  const context={portal:"admin" as const,revision,operation,office:options.data};
  if(view==="Overview")return <OverviewPanel revision={revision}/>;
  if(view==="Staff")return <Team revision={revision} operation={operation} superAdmin={superAdmin}/>;
  if(view==="Catalogue")return <Catalogue {...context}/>;
  if(view==="Documents")return <Documents {...context}/>;
  if(view==="Student publications")return <StudentPublications revision={revision} operation={operation}/>;
  if(view==="Activity")return <Activity revision={revision}/>;
  return <><Message notice={options.error?{text:options.error,error:true}:undefined}/><CrmView view={view} {...context}/></>;
}
function CrmView({view,revision,operation,portal,office}:{view:Tab;revision:number;operation:Mutation;portal:"admin"|"counsellor";office?:OfficeOptions}) {
  const context={revision,operation,portal,office};
  switch(view) {
    case "Shared choice lists":return <SharedChoiceLists revision={revision}/>;
    case "Leads":return <Leads {...context}/>;
    case "Follow-ups":return <FollowUps {...context}/>;
    case "Students":return <Students {...context}/>;
    case "Applications":return <Applications {...context}/>;
    case "Admissions":return <Applications {...context} confirmedOnly/>;
    case "Appointments":return <Appointments {...context}/>;
    default:return null;
  }
}
