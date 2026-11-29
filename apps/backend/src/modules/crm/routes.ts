import { issueInvitation } from "../student/invitation.js";
import { activeCounsellor, hasMeetingConflict } from "./scheduling.js";
import { randomBytes, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Router, type Express, type Request, type Response } from "express";
import { Prisma, type PrismaClient } from "@prisma/client";
import { z } from "zod";
import { academicsSchema, withProfileCompletion } from "../../student-academics.js";
import type { PortalAuthorization } from "../../authorization.js";
import { application, applicationStages, canMove, contact, date, id, label, leadStages, notes, query } from "./rules.js";

type Actor = NonNullable<Awaited<ReturnType<PortalAuthorization>>>;
const pageSize = 25;
const ok = (res:Response, data:unknown, status=200) => res.status(status).json({success:true,data});
class CrmError extends Error { constructor(public status:number,message:string) { super(message); } }
function read<T>(schema:z.ZodType<T>, value:unknown) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new CrmError(422,parsed.error.issues.map(issue=>`${issue.path.join(".")}: ${issue.message}`).join("; "));
  return parsed.data;
}
const missing = () => new CrmError(404,"No matching record is available.");
const conflict = (message:string) => new CrmError(409,message);
const adminOnly = (actor:Actor) => {
  if (actor.role === "COUNSELLOR") throw new CrmError(403,"Administrator access is required.");
};
const superOnly = (actor:Actor) => {
  if (actor.role !== "SUPER_ADMIN") throw new CrmError(403,"Super administrator access is required.");
};
function tracked(db:PrismaClient, work:(tx:Prisma.TransactionClient)=>Promise<unknown>) {
  return db.$transaction(work,{ isolationLevel:Prisma.TransactionIsolationLevel.Serializable });
}
const audit = (tx:Prisma.TransactionClient, actor:Actor, action:string, resourceType:string, resourceId:string, metadata?:Prisma.InputJsonObject) =>
  tx.auditLog.create({data:{actorId:actor.id,action,resourceType,resourceId,metadata}});

const ownerScope = (actor:Actor): Prisma.LeadWhereInput => actor.role === "COUNSELLOR" ? {owner:{userId:actor.id,active:true}} : {};
const studentScope = (actor:Actor): Prisma.StudentProfileWhereInput => actor.role === "COUNSELLOR"
  ? {assignments:{some:{endedAt:null,counsellor:{userId:actor.id,active:true}}}} : {};
const counsellorSelect = {id:true,displayName:true,active:true} as const;
const studentSelect = {id:true,firstName:true,lastName:true,examName:true,marksPercent:true} as const;

export function mountCrm(app:Express,db:PrismaClient,authorize:PortalAuthorization) {
  const admin = Router();
  const counsellor = Router();
  const student = Router();
  app.use("/api/v1/admin/crm",admin);
  app.use("/api/v1/counsellor/crm",counsellor);
  app.use("/api/v1/student/crm",student);
  type Handler = (actor:Actor,req:Request,res:Response)=>Promise<unknown>;
  function route(portal:"admin"|"counsellor"|"student",handler:Handler) {
    return async (req:Request,res:Response) => {
      const actor = await authorize(req,res,portal);
      if (!actor) return;
      try { await handler(actor,req,res); }
      catch(error) {
        if (error instanceof CrmError) res.status(error.status).json({success:false,error:{code:"CRM_REQUEST",message:error.message}});
        else if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002","P2034"].includes(error.code))
          res.status(409).json({success:false,error:{code:"CRM_CONFLICT",message:"The record already exists or changed. Refresh and retry."}});
        else throw error;
      }
    };
  }
  for (const [router,portal] of [[admin,"admin"],[counsellor,"counsellor"]] as const) {
    const access = (handler:Handler) => route(portal,handler);
    router.get("/leads",access(async(actor,req,res)=>{
      const {q,status,page}=read(query,req.query);
      const where:Prisma.LeadWhereInput={...ownerScope(actor),status,OR:q ? [{name:{contains:q,mode:"insensitive"}},{email:{contains:q,mode:"insensitive"}},{phone:{contains:q}}] : undefined};
      const [items,total]=await db.$transaction([
        db.lead.findMany({where,orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize,include:{owner:{select:counsellorSelect}}}),
        db.lead.count({where}),
      ]);
      ok(res,{items,total,page,pageSize});
    }));
    router.get("/leads/:id",access(async(actor,req,res)=>{
      const lead=await db.lead.findFirst({where:{id:read(id,req.params.id),...ownerScope(actor)},include:{owner:{select:counsellorSelect},crmTasks:{orderBy:{dueAt:"asc"},take:50}}});
      if (!lead) throw missing();
      const activity=await db.auditLog.findMany({where:{resourceType:"Lead",resourceId:lead.id},select:{id:true,action:true,createdAt:true,metadata:true},orderBy:{createdAt:"desc"},take:30});
      ok(res,{...lead,activity});
    }));
    router.patch("/leads/:id",access(async(actor,req,res)=>{
      const leadId=read(id,req.params.id);
      const input=read(z.object({status:z.enum(leadStages).optional(),ownerId:id.nullable().optional(),details:contact.extend({email:contact.shape.email.nullable(),exam:contact.shape.exam.nullable(),message:contact.shape.message.nullable()}).optional()}).strict().refine(value=>Object.keys(value).length>0,"Supply a change"),req.body);
      if (input.ownerId !== undefined || input.details) adminOnly(actor);
      const row=await tracked(db,async tx=>{
        const current=await tx.lead.findFirst({where:{id:leadId,...ownerScope(actor)}});
        if (!current) throw missing();
        if (input.status && input.status !== current.status && !canMove("lead",current.status,input.status)) throw conflict("This lead stage transition is unavailable.");
        if (input.ownerId && !await tx.counsellorProfile.findFirst({where:{id:input.ownerId,...activeCounsellor}})) throw missing();
        const updated=await tx.lead.update({where:{id:leadId},data:{...input.details,status:input.status,ownerId:input.ownerId}});
        await audit(tx,actor,"CRM_LEAD_UPDATED","Lead",leadId,{from:current.status,to:updated.status,ownerChanged:current.ownerId!==updated.ownerId});
        return updated;
      });
      ok(res,row);
    }));
    router.get("/tasks",access(async(actor,req,res)=>{
      const {status,page}=read(query,req.query);
      const now=new Date();
      const where:Prisma.CrmTaskWhereInput={lead:ownerScope(actor),completedAt:status==="completed"?{not:null}:null,dueAt:status==="overdue"?{lt:now}:undefined};
      const [items,total]=await db.$transaction([
        db.crmTask.findMany({where,include:{lead:{select:{id:true,name:true}}},orderBy:[{dueAt:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize}),
        db.crmTask.count({where}),
      ]);
      ok(res,{items,total,page,pageSize});
    }));
    router.post("/leads/:id/tasks",access(async(actor,req,res)=>{
      const leadId=read(id,req.params.id);
      const input=read(z.object({title:label,dueAt:date}).strict(),req.body);
      const task=await tracked(db,async tx=>{
        if (!await tx.lead.findFirst({where:{id:leadId,...ownerScope(actor)},select:{id:true}})) throw missing();
        const created=await tx.crmTask.create({data:{...input,leadId}});
        await updateFollowUp(tx,leadId);
        await audit(tx,actor,"CRM_FOLLOWUP_SCHEDULED","Lead",leadId,{taskId:created.id});
        return created;
      });
      ok(res,task,201);
    }));
    router.patch("/tasks/:id",access(async(actor,req,res)=>{
      const taskId=read(id,req.params.id);
      const input=read(z.object({complete:z.boolean().optional(),dueAt:date.optional()}).strict().refine(value=>Object.keys(value).length>0,"Supply a change"),req.body);
      const updated=await tracked(db,async tx=>{
        const current=await tx.crmTask.findFirst({where:{id:taskId,lead:ownerScope(actor)}});
        if (!current) throw missing();
        const row=await tx.crmTask.update({where:{id:taskId},data:{dueAt:input.dueAt,completedAt:input.complete===undefined?undefined:input.complete?current.completedAt??new Date():null}});
        await updateFollowUp(tx,row.leadId);
        await audit(tx,actor,"CRM_FOLLOWUP_UPDATED","Lead",row.leadId,{taskId:taskId,completed:!!row.completedAt});
        return row;
      });
      ok(res,updated);
    }));
    router.get("/applications",access(async(actor,req,res)=>{
      const params=read(query.extend({studentId:id.optional(),status:z.enum(applicationStages).optional()}),req.query);
      const where:Prisma.CrmApplicationWhereInput={studentId:params.studentId,status:params.status,student:studentScope(actor),
        OR:params.q ? [{college:{name:{contains:params.q,mode:"insensitive"}}},{student:{firstName:{contains:params.q,mode:"insensitive"}}}] : undefined};
      const [items,total]=await db.$transaction([db.crmApplication.findMany({where,include:applicationInclude,orderBy:[{updatedAt:"desc"},{id:"desc"}],skip:(params.page-1)*pageSize,take:pageSize}),db.crmApplication.count({where})]);
      ok(res,{items,total,page:params.page,pageSize});
    }));
    router.get("/students",access(async(actor,req,res)=>{
      const {q,page}=read(query,req.query);
      const where:Prisma.StudentProfileWhereInput={...studentScope(actor),OR:q?[{firstName:{contains:q,mode:"insensitive"}},{lastName:{contains:q,mode:"insensitive"}}]:undefined};
      const [items,total]=await db.$transaction([db.studentProfile.findMany({where,select:{...studentSelect,city:true,state:true,assignments:{where:{endedAt:null},select:{counsellor:{select:counsellorSelect}},take:5}},orderBy:[{firstName:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize}),db.studentProfile.count({where})]);
      ok(res,{items,total,page,pageSize});
    }));
    router.get("/appointments",access(async(actor,req,res)=>{
      const {page}=read(query,req.query);
      const where:Prisma.MeetingWhereInput={studentId:{not:null},counsellor:actor.role==="COUNSELLOR"?{userId:actor.id,active:true}:undefined, student:studentScope(actor)};
      const [items,total]=await db.$transaction([db.meeting.findMany({where,include:{student:{select:studentSelect},counsellor:{select:counsellorSelect}},orderBy:[{startsAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize}),db.meeting.count({where})]);
      ok(res,{items,total,page,pageSize});
    }));
  }

  admin.post("/leads",route("admin",async(actor,req,res)=>{
    const data=read(contact,req.body);
    const lead=await tracked(db,async tx=>{
      const row=await tx.lead.create({data:{...data,source:"STAFF"}});
      await audit(tx,actor,"CRM_LEAD_CREATED","Lead",row.id);
      return row;
    });
    ok(res,lead,201);
  }));
  admin.post("/leads/:id/invite",route("admin",async(actor,req,res)=>{
    const leadId=read(id,req.params.id);
    if(!await issueInvitation(db,leadId,actor.id)) throw conflict("An eligible unlinked lead and working email delivery are required.");
    res.sendStatus(204);
  }));
  admin.post("/leads/:id/convert",route("admin",async(actor,req,res)=>{
    const leadId=read(id,req.params.id);
    const profile=await tracked(db,async tx=>{
      const lead=await tx.lead.findUnique({where:{id:leadId}});
      if (!lead) throw missing();
      if (lead.convertedStudentId) return tx.studentProfile.findUniqueOrThrow({where:{id:lead.convertedStudentId},select:studentSelect});
      if (!lead.email || !["COUNSELLING","QUALIFIED","CONVERTED"].includes(lead.status)) throw conflict("Use a qualified or counselling lead with a verified student email.");
      const account=await tx.user.findUnique({where:{email:lead.email.toLowerCase()}});
      if (!account || account.role!=="STUDENT" || !account.emailVerified) throw conflict("A registered, verified student account with the same email is required.");
      const row=await tx.studentProfile.upsert({where:{userId:account.id},update:{},create:{userId:account.id,firstName:account.name,phone:lead.phone},select:studentSelect});
      await tx.lead.update({where:{id:lead.id},data:{status:"CONVERTED",convertedStudentId:row.id}});
      await audit(tx,actor,"CRM_LEAD_CONVERTED","Lead",lead.id,{studentId:row.id});
      return row;
    });
    ok(res,profile);
  }));
  admin.put("/students/:id/academics",route("admin",async(actor,req,res)=>{
    const studentId=read(id,req.params.id);
    const data=withProfileCompletion(read(academicsSchema.strict(),req.body));
    await tracked(db,async tx=>{
      const result=await tx.studentProfile.updateMany({where:{id:studentId},data});
      if(!result.count)throw missing();
      await audit(tx,actor,"CRM_ACADEMIC_RECORD_UPDATED","StudentProfile",studentId);
    });
    res.sendStatus(204);
  }));
  admin.put("/students/:id/assignment",route("admin",async(actor,req,res)=>{
    const studentId=read(id,req.params.id);
    const {counsellorId}=read(z.object({counsellorId:id.nullable()}).strict(),req.body);
    await tracked(db,async tx=>{
      if (!await tx.studentProfile.findUnique({where:{id:studentId},select:{id:true}})) throw missing();
      if (counsellorId && !await tx.counsellorProfile.findFirst({where:{id:counsellorId,...activeCounsellor}})) throw missing();
      const open=await tx.counsellorAssignment.findMany({where:{studentId,endedAt:null},select:{counsellorId:true}});
      if ((open.length===1 && open[0].counsellorId===counsellorId) || (!open.length && !counsellorId)) return;
      await tx.counsellorAssignment.updateMany({where:{studentId,endedAt:null},data:{endedAt:new Date()}});
      if (counsellorId) await tx.counsellorAssignment.create({data:{studentId,counsellorId}});
      await audit(tx,actor,"CRM_ASSIGNMENT_CHANGED","StudentProfile",studentId,{counsellorId});
    });
    res.sendStatus(204);
  }));
  admin.post("/applications",route("admin",async(actor,req,res)=>{
    const input=read(application,req.body);
    const row=await tracked(db,async tx=>{
      const [student,college,course]=await Promise.all([
        tx.studentProfile.findUnique({where:{id:input.studentId},select:{id:true}}),
        tx.college.findUnique({where:{id:input.collegeId},select:{id:true}}),
        tx.crmCourse.findFirst({where:{id:input.courseId,active:true},select:{id:true}}),
      ]);
      if (!student || !college || !course) throw missing();
      const result=await tx.crmApplication.create({data:input});
      await audit(tx,actor,"CRM_APPLICATION_CREATED","CrmApplication",result.id);
      return result;
    });
    ok(res,row,201);
  }));
  admin.patch("/applications/:id",route("admin",async(actor,req,res)=>{
    const appId=read(id,req.params.id);
    const input=read(z.object({status:z.enum(applicationStages).optional(),notes:notes.optional()}).strict().refine(value=>Object.keys(value).length>0,"Supply a change"),req.body);
    const row=await tracked(db,async tx=>{
      const current=await tx.crmApplication.findUnique({where:{id:appId}});
      if (!current) throw missing();
      if(input.status && input.status!==current.status && !canMove("application",current.status,input.status)) throw conflict("This application stage transition is unavailable.");
      const status=input.status??current.status;
      const updated=await tx.crmApplication.update({where:{id:appId},data:{status,notes:input.notes,confirmedAt:status==="CONFIRMED"?current.confirmedAt??new Date():null}});
      await audit(tx,actor,"CRM_APPLICATION_UPDATED","CrmApplication",appId,{from:current.status,to:status});
      return updated;
    });
    ok(res,row);
  }));

  student.get("/applications",route("student",async(actor,_req,res)=>{
    const items=await db.crmApplication.findMany({where:{student:{userId:actor.id}},select:{id:true,cycle:true,status:true,confirmedAt:true,college:{select:{name:true}},course:{select:{name:true}}},orderBy:{updatedAt:"desc"},take:50});
    ok(res,{items});
  }));
  student.get("/appointments",route("student",async(actor,_req,res)=>{
    const items=await db.meeting.findMany({where:{student:{userId:actor.id}},select:{id:true,title:true,startsAt:true,durationMinutes:true,mode:true,status:true,externalUrl:true,counsellor:{select:{displayName:true}}},orderBy:{startsAt:"desc"},take:50});
    ok(res,{items});
  }));

  mountOffice(admin,db,route);
}

const applicationInclude={student:{select:studentSelect},college:{select:{id:true,name:true}},course:{select:{id:true,name:true}}} as const;
async function updateFollowUp(tx:Prisma.TransactionClient,leadId:string) {
  const first=await tx.crmTask.findFirst({where:{leadId,completedAt:null},orderBy:{dueAt:"asc"},select:{dueAt:true}});
  await tx.lead.update({where:{id:leadId},data:{followUpAt:first?.dueAt??null}});
}

function mountOffice(admin:ReturnType<typeof Router>,db:PrismaClient,route:(portal:"admin",handler:(actor:Actor,req:Request,res:Response)=>Promise<unknown>)=>(req:Request,res:Response)=>Promise<void>) {
  const access=(handler:(actor:Actor,req:Request,res:Response)=>Promise<unknown>)=>route("admin",handler);
  admin.get("/overview",access(async(_actor,_req,res)=>{
    const now=new Date();
    const [totalLeads,stages,applications,openFollowUps,overdue,appointments,students,documents,workload]=await db.$transaction([
      db.lead.count(),db.lead.groupBy({by:["status"],orderBy:{status:"asc"},_count:{_all:true}}),
      db.crmApplication.groupBy({by:["status"],orderBy:{status:"asc"},_count:{_all:true}}),
      db.crmTask.count({where:{completedAt:null}}),db.crmTask.count({where:{completedAt:null,dueAt:{lt:now}}}),
      db.meeting.count({where:{studentId:{not:null},status:"SCHEDULED",startsAt:{gte:now}}}), db.studentProfile.count(),
      db.studentDocument.count({where:{status:{in:["UPLOADED","UNDER_REVIEW"]}}}),
      db.counsellorProfile.findMany({where:activeCounsellor,select:{...counsellorSelect,_count:{select:{
        assignments:{where:{endedAt:null}},leads:{where:{status:{notIn:["CONVERTED","LOST"]}}},
        crmMeetings:{where:{status:"SCHEDULED",startsAt:{gte:now}}},
      }}},orderBy:{displayName:"asc"},take:100}),
    ]);
    ok(res,{totalLeads,stages,applications,openFollowUps,overdue,appointments,students,documents,workload});
  }));
  admin.get("/options",access(async(_actor,req,res)=>{
    const {q}=read(query,req.query);
    const [counsellors,colleges,courses]=await db.$transaction([
      db.counsellorProfile.findMany({where:activeCounsellor,select:counsellorSelect,orderBy:{displayName:"asc"},take:100}),
      db.college.findMany({where:q?{name:{contains:q,mode:"insensitive"}}:undefined,select:{id:true,name:true,city:true,state:true,type:true},orderBy:[{name:"asc"},{id:"asc"}],take:80}),
      db.crmCourse.findMany({where:{active:true},orderBy:{name:"asc"},take:100}),
    ]);
    ok(res,{counsellors,colleges,courses});
  }));
  admin.post("/colleges",access(async(actor,req,res)=>{
    const input=read(z.object({name:label,city:label,state:label,type:label,slug:z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100)}).strict(),req.body);
    const row=await tracked(db,async tx=>{
      const college=await tx.college.create({data:input});
      await audit(tx,actor,"CRM_COLLEGE_CREATED","College",college.id);
      return college;
    });
    ok(res,row,201);
  }));
  admin.get("/courses",access(async(_actor,req,res)=>{
    const {q,page}=read(query,req.query);
    const where:Prisma.CrmCourseWhereInput=q?{name:{contains:q,mode:"insensitive"}}:{};
    const [items,total]=await db.$transaction([db.crmCourse.findMany({where,orderBy:[{name:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize}),db.crmCourse.count({where})]);
    ok(res,{items,total,page,pageSize});
  }));
  admin.patch("/courses/:id",access(async(actor,req,res)=>{
    const courseId=read(id,req.params.id);
    const data=read(z.object({name:label,active:z.boolean()}).strict(),req.body);
    await tracked(db,async tx=>{
      const updated=await tx.crmCourse.updateMany({where:{id:courseId},data});
      if(!updated.count)throw missing();
      await audit(tx,actor,"CRM_COURSE_UPDATED","CrmCourse",courseId,{active:data.active});
    });
    res.sendStatus(204);
  }));
  admin.post("/courses",access(async(actor,req,res)=>{
    const input=read(z.object({name:label}).strict(),req.body);
    const row=await tracked(db,async tx=>{
      const course=await tx.crmCourse.create({data:input});
      await audit(tx,actor,"CRM_COURSE_CREATED","CrmCourse",course.id);
      return course;
    });
    ok(res,row,201);
  }));
  admin.get("/documents",access(async(_actor,req,res)=>{
    const params=read(query.extend({status:z.enum(["UPLOADED","UNDER_REVIEW","VERIFIED","REJECTED","REPLACEMENT_REQUESTED"]).optional()}),req.query);
    const where:Prisma.StudentDocumentWhereInput={status:params.status,OR:params.q?[{originalName:{contains:params.q,mode:"insensitive"}},{student:{firstName:{contains:params.q,mode:"insensitive"}}}]:undefined};
    const [items,total]=await db.$transaction([db.studentDocument.findMany({where,select:{id:true,originalName:true,status:true,reviewNote:true,createdAt:true,replacesId:true,replacement:{select:{id:true}},requirement:{select:{title:true}},student:{select:studentSelect}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(params.page-1)*pageSize,take:pageSize}),db.studentDocument.count({where})]);
    ok(res,{items,total,page:params.page,pageSize});
  }));
  admin.patch("/documents/:id",access(async(actor,req,res)=>{
    const documentId=read(id,req.params.id);
    const input=read(z.object({status:z.enum(["UNDER_REVIEW","VERIFIED","REJECTED","REPLACEMENT_REQUESTED"]),reviewNote:notes.optional()}).strict().refine(value=>!["REJECTED","REPLACEMENT_REQUESTED"].includes(value.status)||!!value.reviewNote,"A reason is required for rejection or replacement"),req.body);
    const row=await tracked(db,async tx=>{
      const current=await tx.studentDocument.findUnique({where:{id:documentId},select:{status:true,replacement:{select:{id:true}}}});
      if(!current)throw missing();
      if(current.replacement)throw conflict("Review the latest upload in the replacement chain.");
      if(current.status==="PENDING_UPLOAD")throw conflict("Upload must finish before review.");
      const updated=await tx.studentDocument.update({where:{id:documentId},data:{...input,reviewNote:input.reviewNote||null},select:{id:true,status:true,reviewNote:true}});
      await audit(tx,actor,"CRM_DOCUMENT_REVIEWED","StudentDocument",documentId,{from:current.status,to:input.status});
      return updated;
    });
    ok(res,row);
  }));
  admin.post("/appointments",access(async(actor,req,res)=>{
    const input=read(z.object({title:label,studentId:id,counsellorId:id,startsAt:date,durationMinutes:z.number().int().min(10).max(180),mode:z.enum(["IN_PERSON","ONLINE"]),externalUrl:z.url({protocol:/^https$/}).max(500).optional()}).strict(),req.body);
    if(input.startsAt<=new Date())throw conflict("Choose a future appointment time.");
    const row=await tracked(db,async tx=>{
      if(!await tx.counsellorAssignment.findFirst({where:{studentId:input.studentId,counsellorId:input.counsellorId,endedAt:null,counsellor:activeCounsellor}}))throw conflict("Assign the student to this active counsellor first.");
      if (await hasMeetingConflict(tx, input)) throw conflict("The student or counsellor already has an overlapping appointment.");
      const row=await tx.meeting.create({data:{...input,type:"CRM_COUNSELLING"}});
      await audit(tx,actor,"CRM_APPOINTMENT_SCHEDULED","Meeting",row.id);
      return row;
    });
    ok(res,row,201);
  }));
  admin.patch("/appointments/:id",access(async(actor,req,res)=>{
    const meetingId=read(id,req.params.id);
    const {status}=read(z.object({status:z.enum(["COMPLETED","CANCELLED","NO_SHOW"])}).strict(),req.body);
    await tracked(db,async tx=>{
      const result=await tx.meeting.updateMany({where:{id:meetingId,type:"CRM_COUNSELLING",status:"SCHEDULED",startsAt:status==="CANCELLED"?undefined:{lte:new Date()}},data:{status}});
      if(!result.count)throw conflict("Only scheduled CRM appointments can be updated; completion requires the start time to have passed.");
      await audit(tx,actor,"CRM_APPOINTMENT_UPDATED","Meeting",meetingId,{status});
    });
    res.sendStatus(204);
  }));
  admin.get("/staff",access(async(_actor,req,res)=>{
    const {q,page}=read(query,req.query);
    const where:Prisma.UserWhereInput={role:{in:["ADMIN","SUPER_ADMIN","COUNSELLOR"]},OR:q?[{name:{contains:q,mode:"insensitive"}},{email:{contains:q,mode:"insensitive"}}]:undefined};
    const [items,total]=await db.$transaction([
      db.user.findMany({where,select:{id:true,name:true,email:true,role:true,staffDisabledAt:true,createdAt:true,counsellor:{select:counsellorSelect}},orderBy:[{name:"asc"},{id:"asc"}],skip:(page-1)*pageSize,take:pageSize}),
      db.user.count({where}),
    ]);
    ok(res,{items,total,page,pageSize});
  }));
  admin.post("/staff",access(async(actor,req,res)=>{
    superOnly(actor);
    const input=read(z.object({name:label,email:z.email().transform(value=>value.toLowerCase()),role:z.enum(["ADMIN","COUNSELLOR"]),verifiedWorkMailbox:z.literal(true)}).strict(),req.body);
    const accountId=randomUUID();
    const password=await hashPassword(randomBytes(48).toString("base64url"));
    const row=await tracked(db,async tx=>{
      const user=await tx.user.create({data:{
        id:accountId,name:input.name,email:input.email,role:input.role,emailVerified:true,emailVerifiedAt:new Date(),twoFactorEnabled:true,
        accounts:{create:{id:randomUUID(),accountId,providerId:"credential",password}},
        ...(input.role==="COUNSELLOR"?{counsellor:{create:{displayName:input.name}}}:{}),
      },select:{id:true,name:true,email:true,role:true}});
      await audit(tx,actor,"CRM_STAFF_PROVISIONED","User",user.id,{role:user.role});
      return user;
    });
    ok(res,row,201);
  }));
  admin.patch("/staff/:id",access(async(actor,req,res)=>{
    superOnly(actor);
    const userId=read(id,req.params.id);
    const input=read(z.object({role:z.enum(["ADMIN","COUNSELLOR"]).optional(),active:z.boolean().optional()}).strict().refine(value=>Object.keys(value).length>0,"Supply a change"),req.body);
    await tracked(db,async tx=>{
      const user=await tx.user.findFirst({where:{id:userId,role:{in:["ADMIN","COUNSELLOR"]}},include:{counsellor:true}});
      if(!user)throw missing();
      const role=input.role??user.role;
      const active=input.active??!user.staffDisabledAt;
      if(role===user.role&&active===!user.staffDisabledAt)return;
      const now=new Date();
      await tx.user.update({where:{id:userId},data:{role,staffDisabledAt:active?null:now}});
      await tx.session.deleteMany({where:{userId}});
      if(role==="COUNSELLOR")await tx.counsellorProfile.upsert({where:{userId},create:{userId,displayName:user.name,active},update:{active}});
      if(user.counsellor&&(role!=="COUNSELLOR"||!active)) {
        const profileId=user.counsellor.id;
        await tx.counsellorProfile.update({where:{id:profileId},data:{active:false}});
        await tx.counsellorAssignment.updateMany({where:{counsellorId:profileId,endedAt:null},data:{endedAt:now}});
        await tx.lead.updateMany({where:{ownerId:profileId,status:{notIn:["CONVERTED","LOST"]}},data:{ownerId:null}});
        await tx.meeting.updateMany({where:{counsellorId:profileId,type:"CRM_COUNSELLING",status:"SCHEDULED",startsAt:{gte:now}},data:{status:"CANCELLED"}});
      }
      await audit(tx,actor,"CRM_STAFF_ACCESS_CHANGED","User",userId,{from:user.role,to:role,active});
    });
    res.sendStatus(204);
  }));
  admin.get("/activity",access(async(_actor,req,res)=>{
    const {page}=read(query,req.query);
    const where={OR:[{action:{startsWith:"CRM_"}},{action:{startsWith:"COUNSELLING_"}},{action:{startsWith:"ENGAGEMENT_"}},{action:"STUDENT_GUIDANCE_RESPONSE"}]};
    const [items,total]=await db.$transaction([db.auditLog.findMany({where,select:{id:true,action:true,resourceType:true,resourceId:true,createdAt:true,actor:{select:{name:true}}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:(page-1)*pageSize,take:pageSize}),db.auditLog.count({where})]);
    ok(res,{items,total,page,pageSize});
  }));
}
