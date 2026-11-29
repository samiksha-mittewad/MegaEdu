"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { EmptyState, Skeleton } from "@/app/ui/states";

export type Portal = "admin" | "counsellor" | "student";
export type Page<T> = {items:T[];total:number;pageSize:number;page:number};
export const leadStages = ["NEW","CONTACTED","COUNSELLING","QUALIFIED","CONVERTED","LOST"];
export const nextLead: Record<string,string[]>={NEW:["CONTACTED","LOST"],CONTACTED:["COUNSELLING","QUALIFIED","LOST"],COUNSELLING:["QUALIFIED","LOST"],QUALIFIED:["COUNSELLING","LOST"],LOST:["CONTACTED"]};
export const nextApplication: Record<string,string[]>={EXPLORING:["SUBMITTED","WITHDRAWN"],SUBMITTED:["OFFERED","WITHDRAWN"],OFFERED:["CONFIRMED","WITHDRAWN"],CONFIRMED:["WITHDRAWN"]};
export const display=(value:string)=>value.replaceAll("_"," ").toLowerCase().replace(/^./,letter=>letter.toUpperCase());
const dateFormat=new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});
export const localDate=(value:string|null|undefined)=>value?dateFormat.format(new Date(value)):"—";
export const ist=(value:string)=>value ? new Date(value+":00+05:30").toISOString() : "";
export async function api<T>(portal:Portal,path:string,options?:RequestInit):Promise<T> {
  const response=await fetch(`/api/v1/${portal}/crm${path}`,{cache:"no-store",...options});
  if(response.status===204) return undefined as T;
  const body=await response.json().catch(()=>null);
  if(!response.ok) throw new Error(body?.error?.message??(response.status===401?"Your session ended. Sign in again.":response.status===403?"You don’t have access to this action.":"The CRM request failed. Try again."));
  return body.data as T;
}

export function useResource<T>(portal:Portal,path:string,revision:number): {data?:T;error?:string} {
  const [result,set]=useState<{key:string;data?:T;error?:string}>();
  const key=portal+path+revision;
  useEffect(()=>{
    const controller=new AbortController();
    void api<T>(portal,path,{signal:controller.signal}).then(data=>{if(!controller.signal.aborted)set({key,data});}).catch((error:Error)=>{if(!controller.signal.aborted)set({key,error:error.message});});
    return ()=>controller.abort();
  },[portal,path,key]);
  return result?.key===key ? result : {};
}
export function useMutation(portal:Portal,refresh:()=>void) {
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState<{text:string;error?:boolean}>();
  async function send(path:string,method:string,body:unknown,success:string) {
    setBusy(true); setNotice(undefined);
    try {
      await api(portal,path,{ method, headers:{"Content-Type":"application/json"}, body:JSON.stringify(body) });
      setNotice({text:success}); refresh(); return true;
    } catch (error) { setNotice({text:(error as Error).message,error:true}); return false; }
    finally { setBusy(false); }
  }
  return {send,busy,notice};
}
export type Mutation=ReturnType<typeof useMutation>;
export function Message({notice}:{notice:Mutation["notice"]}) {
  return notice ? <p className="feedback my-3" data-tone={notice.error?"error":"success"} role={notice.error?"alert":"status"}>{notice.text}</p> : null;
}
export function Resource<T>({value,children}:{value:{data?:T;error?:string};children:(data:T)=>ReactNode}) {
  if(value.error) return <Message notice={{text:value.error,error:true}}/>;
  return value.data===undefined?<Skeleton label="Loading CRM records"/>:children(value.data);
}
export function Table({name,head,rows}:{name:string;head:string[];rows:{key:string;cells:ReactNode[]}[]}) {
  if (!rows.length) return <EmptyState title="No matching records">Try changing the filters or add a record when available.</EmptyState>;
  return <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={name}><table>
    <caption className="sr-only">{name}</caption><thead><tr>{head.map(item=><th scope="col" key={item}>{item}</th>)}</tr></thead>
    <tbody>{rows.map(row=><tr key={row.key}>{row.cells.map((cell,index)=>index===0?<th scope="row" key={index}>{cell}</th>:<td key={index}>{cell}</td>)}</tr>)}</tbody>
  </table></div>;
}
export function Pager({page,go,total,size}:{page:number;go:(value:number)=>void;total:number;size:number}) {
  return <div className="action-row my-3 items-center" aria-label="Pagination"><button className="button button-outline" disabled={page<=1} onClick={()=>go(page-1)}>Previous</button><span className="field-hint" role="status">Page {page} · {total} records</span><button className="button button-outline" disabled={page*size>=total} onClick={()=>go(page+1)}>Next</button></div>;
}
export function useFilters() {
  const [q,setQ]=useState("");
  const [search,setSearch]=useState("");
  const [status,setStatus]=useState("");
  const [page,setPage]=useState(1);
  const params=new URLSearchParams({q:search,page:String(page)});
  if(status)params.set("status",status);
  return {q,setQ,search:setSearch,status,setStatus,page,setPage,params:params.toString()};
}
export function Filters({controls,statuses=[],placeholder="Search records"}:{controls:ReturnType<typeof useFilters>;statuses?:string[];placeholder?:string}) {
  const name=useId();
  return <form className="crm-filters" onSubmit={event=>{event.preventDefault();controls.search(controls.q);controls.setPage(1);}}>
    <label className="field-label" htmlFor={name}>{placeholder}<input id={name} className="field" type="search" value={controls.q} onChange={event=>controls.setQ(event.target.value)}/></label>
    {!!statuses.length&&<label className="field-label">Status<select className="field" value={controls.status} onChange={event=>{controls.setStatus(event.target.value);controls.setPage(1);}}><option value="">All statuses</option>{statuses.map(value=><option key={value} value={value}>{display(value)}</option>)}</select></label>}
    <button className="button button-outline">Search</button>
  </form>;
}
export function Field({name,label=name,type="text",required=true,value,min,max}:{name:string;label?:string;type?:string;required?:boolean;value?:string;min?:number;max?:number}) {
  return <label className="field-label">{label}<input className="field" name={name} type={type} required={required} defaultValue={value} min={min} max={max}/></label>;
}
export function Select({name,label,options,required=true,value}:{name:string;label:string;options:{id:string;name:string}[];required?:boolean;value?:string}) {
  return <label className="field-label">{label}<select className="field" name={name} required={required} defaultValue={value??""}><option value="">{required?"Select "+label.toLowerCase():"Unassigned"}</option>{options.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>;
}
export function ActionForm({children,submit,onSubmit,busy}:{children:ReactNode;submit:string;onSubmit:(form:FormData)=>Promise<boolean>;busy:boolean}) {
  return <form className="crm-form" onSubmit={async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();const form=event.currentTarget;if(await onSubmit(new FormData(form)))form.reset();
  }}>{children}<div><button className="button" disabled={busy}>{busy?"Saving…":submit}</button></div></form>;
}
export const text=(form:FormData,key:string)=>String(form.get(key)??"").trim();
export const fields=(form:FormData, names:string[])=>Object.fromEntries(names.flatMap(name=>{const value=text(form,name);return value?[[name,value]]:[];}));
export type Option={id:string;name:string};
export type OfficeOptions={counsellors:{id:string;displayName:string}[];colleges:Option[];courses:Option[]};
export type Student={id:string;firstName:string;lastName:string|null;examName:string|null;marksPercent:number|null;city:string|null;state:string|null;assignments?:{counsellor:{id:string;displayName:string}}[]};
export const studentName=(student:Pick<Student,"firstName"|"lastName">)=>[student.firstName,student.lastName].filter(Boolean).join(" ");
export const counsellorOptions=(options:OfficeOptions|undefined)=>options?.counsellors.map(row=>({id:row.id,name:row.displayName}))??[];
