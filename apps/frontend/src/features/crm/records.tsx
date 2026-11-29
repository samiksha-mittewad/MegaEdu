"use client";

import Link from "next/link";
import { DocumentChecklist } from "./student-services";
import { useState } from "react";
import { ActionForm, Field, Filters, Pager, Resource, Select, Table, counsellorOptions, display, fields, ist, localDate, nextApplication, studentName, text, useFilters, useResource, type Mutation, type OfficeOptions, type Option, type Page, type Portal, type Student } from "./common";

type Context={portal:Portal;revision:number;operation:Mutation;office?:OfficeOptions};
type Application={id:string;student?:Student;college:Option;course:Option;cycle:number;status:string;confirmedAt:string|null;notes?:string|null};
type Appointment={id:string;title:string;student?:Student;counsellor?:{displayName:string}|null;startsAt:string;durationMinutes:number;mode:string;status:string;externalUrl?:string|null};
const statuses=["EXPLORING","SUBMITTED","OFFERED","CONFIRMED","WITHDRAWN"];

function StudentPicker({revision}:{revision:number}) {
  const [search,setSearch]=useState("");
  const resource=useResource<Page<Student>>("admin","/students?q="+encodeURIComponent(search),revision);
  return <div className="space-y-2"><label className="field-label">Find a student<input className="field" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search registered student profiles"/></label>
    <Select name="studentId" label="Student" options={resource.data?.items.map(row=>({id:row.id,name:studentName(row)}))??[]}/>
  </div>;
}
function CollegePicker({revision}:{revision:number}) {
  const [search,setSearch]=useState("");
  const resource=useResource<OfficeOptions>("admin","/options?q="+encodeURIComponent(search),revision);
  return <div className="space-y-2"><label className="field-label">Find a college<input className="field" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search the college catalogue"/></label><Select name="collegeId" label="College" options={resource.data?.colleges??[]}/></div>;
}

export function Students({portal,revision,operation,office}:Context) {
  const controls=useFilters();
  const resource=useResource<Page<Student>>(portal,"/students?"+controls.params,revision);
  return <><Filters controls={controls} placeholder="Find a student profile"/><Resource value={resource}>{data=><>
    <Table name="Student assignments" head={portal==="admin"?["Student","Academics","Location","Counsellor","Manage"]:["Student","Academics","Location","Counsellor"]} rows={data.items.map(row=>({
      key:row.id,cells:[portal==="counsellor"?<Link key="case" className="text-action" href={`/counsellor/students/${row.id}`}>{studentName(row)}</Link>:studentName(row),[row.examName,row.marksPercent==null?null:row.marksPercent+"%"].filter(Boolean).join(" · ")||"—",[row.city,row.state].filter(Boolean).join(", ")||"—",row.assignments?.map(link=>link.counsellor.displayName).join(", ")||"Unassigned",...(portal==="admin"?[
        <div key="manage" className="space-y-2"><details><summary>Assign counsellor</summary><ActionForm submit="Update assignment" busy={operation.busy} onSubmit={form=>operation.send("/students/"+row.id+"/assignment","PUT",{counsellorId:text(form,"counsellor")||null},"Student assignment updated.")}>
          <Select name="counsellor" label={`Counsellor for ${studentName(row)}`} options={counsellorOptions(office)} required={false} value={row.assignments?.[0]?.counsellor.id}/>
        </ActionForm></details><details><summary>Edit academic record</summary>
          <ActionForm busy={operation.busy} submit="Save academics" onSubmit={form=>operation.send("/students/"+row.id+"/academics","PUT",{city:text(form,"city"),state:text(form,"state"),examName:text(form,"examName"),marksPercent:text(form,"marksPercent")===""?null:Number(text(form,"marksPercent"))},"Academic record updated.")}>
            <Field name="city" label="City" required={false} value={row.city??undefined}/><Field name="state" label="State" required={false} value={row.state??undefined}/><Field name="examName" label="Exam name" required={false} value={row.examName??undefined}/>
            <label className="field-label">Marks (%)<input name="marksPercent" className="field" type="number" min={0} max={100} step="any" defaultValue={row.marksPercent??""}/></label>
          </ActionForm>
        </details></div>
      ]:[])],
    }))}/>
    <Pager page={controls.page} go={controls.setPage} total={data.total} size={data.pageSize}/>
  </>}</Resource></>;
}

export function Applications({portal,revision,operation,office,confirmedOnly=false}:Context&{confirmedOnly?:boolean}) {
  const controls=useFilters();
  const resource=useResource<Page<Application>>(portal,"/applications?"+(confirmedOnly ? new URLSearchParams({...Object.fromEntries(new URLSearchParams(controls.params)),status:"CONFIRMED"}).toString() : controls.params),revision);
  return <>
    {portal==="admin"&&!confirmedOnly&&<details className="neet-panel mb-4"><summary>Add a college application</summary>
      <ActionForm submit="Create application" busy={operation.busy} onSubmit={form=>operation.send("/applications","POST",{...fields(form,["studentId","collegeId","courseId","notes"]),cycle:Number(text(form,"cycle"))},"Application recorded.")}>
        <div className="form-grid"><StudentPicker revision={revision}/><CollegePicker revision={revision}/><Select name="courseId" label="Course" options={office?.courses??[]}/><Field name="cycle" label="Admission cycle" type="number" min={2000} max={2100}/></div>
        <label className="field-label">Internal notes<textarea className="field" name="notes" rows={2} maxLength={3000}/></label>
      </ActionForm>
    </details>}
    <Filters controls={controls} statuses={confirmedOnly ? [] : statuses} placeholder="Search by college or student"/>
    <Resource value={resource}>{data=><><Table name="College applications" head={["College","Student","Course / cycle","Stage","Confirmed","Details"]} rows={data.items.map(row=>({key:row.id,cells:[
      row.college.name,row.student?studentName(row.student):"—",`${row.course.name} · ${row.cycle}`,display(row.status),localDate(row.confirmedAt),
      <details key="edit"><summary>Application details</summary><p className="field-hint whitespace-pre-wrap">{row.notes||"No internal notes."}</p>{portal==="admin"&&<ActionForm submit="Save application" busy={operation.busy} onSubmit={form=>operation.send("/applications/"+row.id,"PATCH",{status:text(form,"status"),notes:text(form,"notes")},"Application updated.")}>
        <Select name="status" label="Stage" value={row.status} options={[row.status,...(nextApplication[row.status]??[])].map(id=>({id,name:display(id)}))}/><label className="field-label">Internal notes<textarea name="notes" className="field" rows={2} maxLength={3000} defaultValue={row.notes??""}/></label>
      </ActionForm>}</details>,
    ]}))}/><Pager page={controls.page} go={controls.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </>;
}

function PortalSlots({revision,office,operation}:Context) {
  const slots=useResource<{id:string;startsAt:string;durationMinutes:number;mode:string;meetingId:string|null;counsellor:{displayName:string}}[]>("admin","/portal-slots",revision);
  return <details className="neet-panel mb-4"><summary>Publish student booking slots</summary>
    <ActionForm submit="Publish slot" busy={operation.busy} onSubmit={form=>operation.send("/portal-slots","POST",{
      counsellorId:text(form,"counsellorId"),mode:text(form,"mode"),startsAt:ist(text(form,"startsAt")),durationMinutes:Number(text(form,"durationMinutes")),
    },"Booking slot published.")}>
      <div className="form-grid"><Select name="counsellorId" label="Counsellor" options={counsellorOptions(office)}/>
        <Field name="startsAt" label="Start (IST)" type="datetime-local"/><Field name="durationMinutes" label="Duration in minutes" type="number" min={10} max={180} value="30"/>
        <Select name="mode" label="Meeting format" options={[{id:"IN_PERSON",name:"In person"},{id:"PHONE",name:"Phone"},{id:"ONLINE",name:"Online"}]}/></div>
    </ActionForm>
    <Resource value={slots}>{items=><Table name="Published booking slots" head={["Counsellor","Start (IST)","Mode","Status"]} rows={items.map(slot=>({key:slot.id,cells:[
      slot.counsellor.displayName,localDate(slot.startsAt),display(slot.mode),
      slot.meetingId ? "Claimed" : <button key="withdraw" className="text-action" disabled={operation.busy}
        onClick={()=>void operation.send("/portal-slots/"+slot.id,"DELETE",undefined,"Slot withdrawn.")}>Withdraw slot</button>,
    ]}))}/>}</Resource>
  </details>;
}

export function Appointments({portal,revision,operation,office}:Context) {
  const [page,setPage]=useState(1);
  const resource=useResource<Page<Appointment>>(portal,"/appointments?page="+page,revision);
  return <>
    {portal==="admin"&&<details className="neet-panel mb-4"><summary>Schedule counselling</summary>
      <ActionForm submit="Schedule appointment" busy={operation.busy} onSubmit={form=>operation.send("/appointments","POST",{...fields(form,["title","studentId","counsellorId","mode","externalUrl"]),startsAt:ist(text(form,"startsAt")),durationMinutes:Number(text(form,"durationMinutes"))},"Appointment scheduled.")}>
        <div className="form-grid"><Field name="title" label="Appointment title"/><StudentPicker revision={revision}/><Select name="counsellorId" label="Assigned counsellor" options={counsellorOptions(office)}/><Field name="startsAt" label="Start in India time" type="datetime-local"/><Field name="durationMinutes" label="Duration (minutes)" type="number" min={10} max={180} value="30"/><Select name="mode" label="Meeting format" options={[{id:"IN_PERSON",name:"In person"},{id:"ONLINE",name:"Online"}]}/><Field name="externalUrl" label="HTTPS meeting link" type="url" required={false}/></div>
      </ActionForm>
    </details>}
    {portal==="admin" && <PortalSlots revision={revision} office={office} operation={operation} portal={portal}/>}
    <Resource value={resource}>{data=><><Table name="Counselling appointments" head={["Appointment","Student","Counsellor","Start (IST)","Duration","Status","Actions"]} rows={data.items.map(row=>({key:row.id,cells:[
      row.title,row.student?studentName(row.student):"—",row.counsellor?.displayName??"—",localDate(row.startsAt),row.durationMinutes+" min",display(row.status),
      <div key="actions" className="action-row">{row.externalUrl&&row.status==="SCHEDULED"&&<a className="text-action" href={row.externalUrl} target="_blank" rel="noreferrer">Meeting link</a>}
        {portal==="admin"&&row.status==="SCHEDULED"&&<>
          <button className="text-action" disabled={operation.busy} onClick={()=>void operation.send("/appointments/"+row.id,"PATCH",{status:"CANCELLED"},"Appointment cancelled.")}>Cancel</button>
          {new Date(row.startsAt)<=new Date()&&["COMPLETED","NO_SHOW"].map(status=><button key={status} className="text-action" disabled={operation.busy} onClick={()=>void operation.send("/appointments/"+row.id,"PATCH",{status},"Appointment updated.")}>{display(status)}</button>)}
        </>}
      </div>,
    ]}))}/><Pager page={page} go={setPage} total={data.total} size={data.pageSize}/></>}</Resource>
  </>;
}
export function Documents({revision,operation}:Context) {
  const controls=useFilters();
  const resource=useResource<Page<{id:string;originalName:string;student:Student;status:string;reviewNote:string|null;replacesId:string|null;replacement:{id:string}|null;requirement:{title:string}|null}>>("admin","/documents?"+controls.params,revision);
  const statuses=["UPLOADED","UNDER_REVIEW","VERIFIED","REJECTED","REPLACEMENT_REQUESTED"];
  return <><DocumentChecklist revision={revision} operation={operation} studentPicker={<StudentPicker revision={revision}/>}/><Filters controls={controls} statuses={statuses} placeholder="Find a document or student"/><Resource value={resource}>{data=><>
    <Table name="Document reviews" head={["Document","Student","Status","Review"]} rows={data.items.map(row=>({key:row.id,cells:[
      <a key="file" className="text-action" href={"/api/v1/records/admin/documents/"+row.id}>{row.originalName}{row.requirement && ` · ${row.requirement.title}`}{row.replacesId && " · Replacement"}</a>,studentName(row.student),row.replacement?"Superseded":display(row.status),row.replacement?"Review latest upload":row.status==="PENDING_UPLOAD"?"Awaiting upload":
      <details key="review"><summary>Review document</summary><ActionForm submit="Save review" busy={operation.busy} onSubmit={form=>operation.send("/documents/"+row.id,"PATCH",{status:text(form,"status"),reviewNote:text(form,"reviewNote")},"Document review saved.")}>
        <Select name="status" label="Review decision" value={row.status==="UPLOADED"?"UNDER_REVIEW":row.status} options={statuses.slice(1).map(id=>({id,name:display(id)}))}/>
        <label className="field-label">Internal review note<textarea name="reviewNote" className="field" maxLength={3000} rows={2} defaultValue={row.reviewNote??""}/></label>
      </ActionForm></details>,
    ]}))}/><Pager page={controls.page} go={controls.setPage} total={data.total} size={data.pageSize}/></>}</Resource></>;
}

export function Catalogue({revision,operation}:Context) {
  const [q,setQ]=useState("");
  const resource=useResource<OfficeOptions>("admin","/options?q="+encodeURIComponent(q),revision);
  const courseFilter=useFilters();
  const courseRows=useResource<Page<Option&{active:boolean}>>("admin","/courses?"+courseFilter.params,revision);
  return <div className="crm-split">
    <section className="neet-panel"><h2>College records</h2><p className="field-hint">New colleges are internal until independently verified through the existing directory process.</p>
      <details className="my-4"><summary>Add college</summary><ActionForm submit="Add internal college" busy={operation.busy} onSubmit={form=>operation.send("/colleges","POST",fields(form,["name","slug","city","state","type"]),"College added to the CRM.")}>
        <div className="form-grid"><Field name="name" label="College name"/><Field name="slug" label="Stable slug (lowercase and hyphens)"/><Field name="city" label="City"/><Field name="state" label="State"/><Field name="type" label="Ownership / institution type"/></div>
      </ActionForm></details>
      <label className="field-label">Search colleges<input className="field" type="search" value={q} onChange={event=>setQ(event.target.value)}/></label>
      <Resource value={resource}>{data=><Table name="Internal colleges" head={["College","City","State","Type"]} rows={data.colleges.map(row=>{const college=row as Option&{city:string;state:string;type:string};return {key:row.id,cells:[row.name,college.city,college.state,college.type]};})}/>}</Resource>
    </section>
    <section className="neet-panel"><h2>Courses</h2><ActionForm submit="Add course" busy={operation.busy} onSubmit={form=>operation.send("/courses","POST",{name:text(form,"name")},"Course added.")}><Field name="name" label="Course name"/></ActionForm>
      <Filters controls={courseFilter} placeholder="Find a course"/>
      <Resource value={courseRows}>{data=><><Table name="Courses" head={["Course","State","Manage"]} rows={data.items.map(row=>({key:row.id,cells:[row.name,row.active?"Active":"Archived",
        <details key="edit"><summary>Edit course</summary><ActionForm submit="Save course" busy={operation.busy} onSubmit={form=>operation.send("/courses/"+row.id,"PATCH",{name:text(form,"name"),active:form.has("active")},"Course updated.")}>
          <Field name="name" label="Course name" value={row.name}/><label className="neet-check"><input type="checkbox" name="active" defaultChecked={row.active}/>Accept new applications</label>
        </ActionForm></details>]}))}/><Pager page={courseFilter.page} go={courseFilter.setPage} total={data.total} size={data.pageSize}/></>}</Resource>
    </section>
  </div>;
}

export function StudentJourney() {
  const applications=useResource<{items:Application[]}>("student","/applications",0);
  const appointments=useResource<{items:Appointment[]}>("student","/appointments",0);
  return <section className="crm-workspace"><h1>My admissions</h1><p className="text-megas-muted">Track the applications and appointments recorded by your admissions team.</p>
    <section className="neet-panel my-4"><h2>Your applications</h2><Resource value={applications}>{data=><Table name="My applications" head={["College","Course","Cycle","Stage","Confirmed (IST)"]} rows={data.items.map(row=>({key:row.id,cells:[row.college.name,row.course.name,row.cycle,display(row.status),localDate(row.confirmedAt)]}))}/>}</Resource></section>
    <section className="neet-panel"><h2>Your appointments</h2><Resource value={appointments}>{data=><Table name="My appointments" head={["Appointment","Counsellor","Start (IST)","Status","Meeting"]} rows={data.items.map(row=>({key:row.id,cells:[row.title,row.counsellor?.displayName??"—",localDate(row.startsAt),display(row.status),row.externalUrl&&row.status==="SCHEDULED"?<a key="join" className="text-action" href={row.externalUrl} target="_blank" rel="noreferrer">Open meeting link</a>:display(row.mode)]}))}/>}</Resource></section>
  </section>;
}
