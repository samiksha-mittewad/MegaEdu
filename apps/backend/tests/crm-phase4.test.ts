import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import express from "express";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountCrm } from "../src/modules/crm/routes.js";
import { canMove } from "../src/modules/crm/rules.js";

it("does not skip offer review or silently reopen a withdrawn application",()=>{
  expect(canMove("application","EXPLORING","CONFIRMED")).toBe(false);
  expect(canMove("application","OFFERED","CONFIRMED")).toBe(true);
  expect(canMove("application","WITHDRAWN","EXPLORING")).toBe(false);
  expect(canMove("lead","QUALIFIED","CONVERTED")).toBe(false);
});

describe.runIf(process.env.RUN_CRM_DB_TESTS==="1")("Phase 4 PostgreSQL workflows",()=>{
  const db=new PrismaClient();
  const app=express();
  app.use(express.json());
  const scope=randomUUID();
  const authorities={super:"SUPER_ADMIN",admin:"ADMIN",counsellor:"COUNSELLOR",otherCounsellor:"COUNSELLOR",student:"STUDENT",otherStudent:"STUDENT"} as const;
  const identity=Object.fromEntries(Object.entries(authorities).map(([key,role])=>[key,{id:randomUUID(),email:`${key.toLowerCase()}-${scope}@example.test`,name:key,role,emailVerified:true,twoFactorEnabled:true}])) as {
    [Key in keyof typeof authorities]:{id:string;email:string;name:string;role:typeof authorities[Key];emailVerified:true;twoFactorEnabled:boolean};
  };
  const auth:PortalAuthorization=async(req,res,portal)=>{
    const key=req.get("X-Test-Actor") as keyof typeof identity;
    if (!Object.hasOwn(identity,key)) {res.sendStatus(401);return;}
    const actor=identity[key];
    const allowed=portal==="admin"?["ADMIN","SUPER_ADMIN"].includes(actor.role):actor.role===portal.toUpperCase();
    if (!allowed){res.sendStatus(403);return;}
    return actor;
  };
  mountCrm(app,db,auth);
  const api=request(app);
  const admin="/api/v1/admin/crm";
  const counsellor="/api/v1/counsellor/crm";
  const student="/api/v1/student/crm";
  let counsellorId:string, leadId:string, studentId:string, applicationId:string, meetingId:string, collegeId:string, courseId:string, documentId:string, documentTypeId:string, staffId:string;
  beforeAll(async()=>{
    await db.user.createMany({data:Object.values(identity)});
    counsellorId=(await db.counsellorProfile.create({data:{userId:identity.counsellor.id,displayName:"QA counsellor"}})).id;
    await db.counsellorProfile.create({data:{userId:identity.otherCounsellor.id,displayName:"Other counsellor"}});
  });
  afterAll(async()=>{
    if(documentId)await db.studentDocument.deleteMany({where:{id:documentId}});
    if(documentTypeId)await db.documentType.deleteMany({where:{id:documentTypeId}});
    if(meetingId)await db.meeting.deleteMany({where:{id:meetingId}});
    if(applicationId)await db.crmApplication.deleteMany({where:{id:applicationId}});
    if(leadId){await db.crmTask.deleteMany({where:{leadId}});await db.lead.deleteMany({where:{id:leadId}});}
    if(collegeId)await db.college.deleteMany({where:{id:collegeId}});
    if(courseId)await db.crmCourse.deleteMany({where:{id:courseId}});
    await db.auditLog.deleteMany({where:{actorId:{in:Object.values(identity).map(actor=>actor.id)},action:{startsWith:"CRM_"}}});
    await db.user.deleteMany({where:{id:{in:[...Object.values(identity).map(actor=>actor.id),...(staffId?[staffId]:[])]}}});
    await db.$disconnect();
  });
  it("scopes enquiries, schedules follow-ups and links a verified student exactly once",async()=>{
    await api.get(admin+"/leads").expect(401);
    await api.get(admin+"/leads").set("X-Test-Actor","counsellor").expect(403);
    const lead=await api.post(admin+"/leads").set("X-Test-Actor","admin").send({name:"QA lead",phone:"9000000000",email:identity.student.email}).expect(201);
    leadId=lead.body.data.id;
    await api.patch(admin+"/leads/"+leadId).set("X-Test-Actor","admin").send({status:"QUALIFIED"}).expect(409);
    await api.patch(admin+"/leads/"+leadId).set("X-Test-Actor","admin").send({status:"CONTACTED",ownerId:counsellorId}).expect(200);
    await api.get(counsellor+"/leads/"+leadId).set("X-Test-Actor","otherCounsellor").expect(404);
    await api.patch(counsellor+"/leads/"+leadId).set("X-Test-Actor","counsellor").send({ownerId:null}).expect(403);
    await api.patch(counsellor+"/leads/"+leadId).set("X-Test-Actor","counsellor").send({status:"COUNSELLING"}).expect(200);
    const dueAt=new Date().toISOString();
    const task=await api.post(counsellor+"/leads/"+leadId+"/tasks").set("X-Test-Actor","counsellor").send({title:"QA callback",dueAt}).expect(201);
    expect((await db.lead.findUniqueOrThrow({where:{id:leadId}})).followUpAt?.toISOString()).toBe(dueAt);
    await api.patch(counsellor+"/tasks/"+task.body.data.id).set("X-Test-Actor","otherCounsellor").send({complete:true}).expect(404);
    await api.patch(counsellor+"/tasks/"+task.body.data.id).set("X-Test-Actor","counsellor").send({complete:true}).expect(200);
    expect((await db.lead.findUniqueOrThrow({where:{id:leadId}})).followUpAt).toBeNull();
    const converted=await api.post(admin+"/leads/"+leadId+"/convert").set("X-Test-Actor","admin").send({}).expect(200);
    studentId=converted.body.data.id;
    const repeat=await api.post(admin+"/leads/"+leadId+"/convert").set("X-Test-Actor","admin").send({}).expect(200);
    expect(repeat.body.data.id).toBe(studentId);
  });
  it("tracks assignments, academics, admissions, document reviews and non-overlapping appointments",async()=>{
    await api.put(admin+"/students/"+studentId+"/assignment").set("X-Test-Actor","admin").send({counsellorId}).expect(204);
    await api.put(admin+"/students/"+studentId+"/assignment").set("X-Test-Actor","admin").send({counsellorId}).expect(204);
    expect(await db.counsellorAssignment.count({where:{studentId,endedAt:null}})).toBe(1);
    await api.put(admin+"/students/"+studentId+"/academics").set("X-Test-Actor","admin").send({city:"Akola",state:"Maharashtra",examName:"NEET",marksPercent:101}).expect(422);
    await api.put(admin+"/students/"+studentId+"/academics").set("X-Test-Actor","admin").send({city:"Akola",state:"Maharashtra",examName:"NEET",marksPercent:90}).expect(204);
    expect((await db.studentProfile.findUniqueOrThrow({where:{id:studentId}})).profileCompletion).toBe(100);
    const college=await api.post(admin+"/colleges").set("X-Test-Actor","admin").send({name:"QA college",slug:"qa-"+scope,city:"Akola",state:"Maharashtra",type:"QA"}).expect(201);
    collegeId=college.body.data.id;
    expect(college.body.data.lastVerifiedAt).toBeNull();
    const course=await api.post(admin+"/courses").set("X-Test-Actor","admin").send({name:"QA "+scope}).expect(201);
    courseId=course.body.data.id;
    const input={studentId,collegeId,courseId,cycle:2026,notes:"Internal QA note"};
    const application=await api.post(admin+"/applications").set("X-Test-Actor","admin").send(input).expect(201);
    applicationId=application.body.data.id;
    await api.post(admin+"/applications").set("X-Test-Actor","admin").send(input).expect(409);
    await api.patch(admin+"/applications/"+applicationId).set("X-Test-Actor","admin").send({status:"CONFIRMED"}).expect(409);
    for (const status of ["SUBMITTED","OFFERED","CONFIRMED"]) await api.patch(admin+"/applications/"+applicationId).set("X-Test-Actor","admin").send({status}).expect(200);
    const view=await api.get(student+"/applications").set("X-Test-Actor","student").expect(200);
    expect(view.body.data.items[0]).toMatchObject({status:"CONFIRMED",id:applicationId});
    expect(view.body.data.items[0]).not.toHaveProperty("notes");
    expect((await api.get(student+"/applications").set("X-Test-Actor","otherStudent").expect(200)).body.data.items).toEqual([]);
    expect((await api.get(counsellor+"/applications").set("X-Test-Actor","otherCounsellor").expect(200)).body.data.total).toBe(0);
    const meeting={title:"QA appointment",studentId,counsellorId,startsAt:new Date(Date.now()+3600_000).toISOString(),durationMinutes:30,mode:"IN_PERSON"};
    const scheduled=await api.post(admin+"/appointments").set("X-Test-Actor","admin").send(meeting).expect(201);
    meetingId=scheduled.body.data.id;
    await api.post(admin+"/appointments").set("X-Test-Actor","admin").send(meeting).expect(409);
    expect((await api.get(student+"/appointments").set("X-Test-Actor","student").expect(200)).body.data.items[0].id).toBe(meetingId);
    await api.patch(admin+"/appointments/"+meetingId).set("X-Test-Actor","admin").send({status:"COMPLETED"}).expect(409);
    await api.patch(admin+"/appointments/"+meetingId).set("X-Test-Actor","admin").send({status:"CANCELLED"}).expect(204);
    documentTypeId=(await db.documentType.create({data:{name:"QA document",slug:"qa-"+scope}})).id;
    documentId=(await db.studentDocument.create({data:{studentId,typeId:documentTypeId,originalName:"qa.pdf",objectKey:scope+".pdf",mimeType:"application/pdf",sizeBytes:12}})).id;
    await api.patch(admin+"/documents/"+documentId).set("X-Test-Actor","admin").send({status:"REJECTED"}).expect(422);
    await api.patch(admin+"/documents/"+documentId).set("X-Test-Actor","admin").send({status:"VERIFIED"}).expect(200);
    const overview=await api.get(admin+"/overview").set("X-Test-Actor","admin").expect(200);
    expect(overview.body.data.applications).toContainEqual({status:"CONFIRMED",_count:{_all:1}});
    expect(await db.auditLog.count({where:{resourceType:"StudentDocument",resourceId:documentId,action:"CRM_DOCUMENT_REVIEWED"}})).toBe(1);
  });
  it("restricts staff provisioning and revokes existing sessions when access is suspended",async()=>{
    const input={name:"QA staff",email:`qa-staff-${scope}@example.test`,role:"COUNSELLOR",verifiedWorkMailbox:true};
    await api.post(admin+"/staff").set("X-Test-Actor","admin").send(input).expect(403);
    const created=await api.post(admin+"/staff").set("X-Test-Actor","super").send(input).expect(201);
    staffId=created.body.data.id;
    expect(created.body.data).not.toHaveProperty("password");
    await db.session.create({data:{userId:staffId,expiresAt:new Date(Date.now()+3600_000)}});
    await api.patch(admin+"/staff/"+staffId).set("X-Test-Actor","admin").send({active:false}).expect(403);
    await api.patch(admin+"/staff/"+staffId).set("X-Test-Actor","super").send({active:false}).expect(204);
    expect(await db.session.count({where:{userId:staffId}})).toBe(0);
    expect((await db.user.findUniqueOrThrow({where:{id:staffId}})).staffDisabledAt).not.toBeNull();
    await api.patch(admin+"/staff/"+identity.super.id).set("X-Test-Actor","super").send({active:false}).expect(404);
  });
});
