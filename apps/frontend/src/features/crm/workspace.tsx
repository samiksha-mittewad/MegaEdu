"use client";

import { useState } from "react";
import { FollowUps, Leads } from "./leads";
import { SharedChoiceLists, StudentPublications } from "./student-services";
import { Applications, Appointments, Catalogue, Documents, Students } from "./records";
import { ActionForm, Field, Filters, Message, Pager, Resource, Select, Table, display, fields, localDate, text, useFilters, useMutation, useResource, type Mutation, type OfficeOptions, type Page, type Portal } from "./common";
import "./crm.css";

type Staff={id:string;name:string;email:string;role:string;staffDisabledAt:string|null};
const adminTabs = ["Leads", "Students", "Applications", "Follow-ups", "Appointments", "Documents"];
const secondaryTabs = ["Admissions", "Staff", "Catalogue", "Student publications", "Activity"];
const tabLabels: Record<string, string> = {
  Leads: "Enquiries", Applications: "Admission applications", Admissions: "Confirmed admissions",
  Staff: "Team settings", Catalogue: "Colleges and courses", "Student publications": "Student resources and deadlines",
};
const counsellorTabs=["Leads","Follow-ups","Students","Applications","Appointments","Shared choice lists"];
type Tab=typeof adminTabs[number];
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
  const [view,setView]=useState<Tab>(initialView ?? "Leads");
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
