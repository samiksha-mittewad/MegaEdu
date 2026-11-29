import { createHash, randomUUID } from "node:crypto";
import { json, Router, type Express, type Response } from "express";
import type { PrismaClient } from "@prisma/client";
import { z } from "zod";
import type { PortalAuthorization } from "../../authorization.js";
import { compareCutoffs } from "./engine.js";
import { authority, course, datasetSchema, predictionSchema, round, type Dataset, type PredictionInput } from "./schema.js";

type Catalogue = Pick<Dataset, "colleges" | "options">;
type Published = { version: string; catalogue: Catalogue };
const empty: Catalogue = { colleges: [], options: [] };
const guidance = "Historical allotment ranks are not eligibility decisions, admission probabilities or guarantees.";
const versionInput = z.object({ version: z.string().regex(/^[a-z0-9-]{1,100}$/) }).strict();
const searchInput = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25), offset: z.coerce.number().int().min(0).max(150000).default(0),
  q: z.string().trim().max(120).default(""), year: z.coerce.number().int().min(2022).max(2026).optional(),
  authority: authority.optional(), course: course.optional(), round: round.optional(),
  state: z.string().trim().max(100).optional(), quota: z.string().trim().max(100).optional(), category: z.string().trim().max(100).optional(),
  rankType: z.enum(["AIR", "State merit rank"]).optional(), optionId: z.string().max(100).optional(),
}).strict();
function fail(res: Response, status: number, code: string, message: string) {
  res.status(status).json({ success: false, error: { code, message } });
}
const success = (res: Response, data: unknown) => res.json({ success: true, data });

export function mountNeet(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const api = Router();
  const admin = Router();
  const parseRequest = json({limit:"32kb"});
  api.use(parseRequest);
  app.use("/api/v1/neet", api);
  app.use("/api/v1/admin/neet", admin);
  async function published() {
    const [data] = await db.$queryRaw<Published[]>`SELECT d."version", d."catalogue" FROM "NeetPublication" p JOIN "NeetDataset" d ON d."version"=p."version" WHERE p."id"=1 AND d."approvedAt" IS NOT NULL`;
    return data;
  }
  async function cutoffs(version: string) {
    return db.$queryRaw<Dataset["cutoffs"]>`SELECT "optionId", "year", "rankType", "openingRank", "closingRank", "sourceUrl", "sourceSha256"
      FROM "NeetCutoff" WHERE "datasetVersion"=${version} ORDER BY "year" DESC, "optionId", "rankType"`;
  }
  api.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });
  api.get("/catalogue", async (_req, res) => {
    const active = await published();
    success(res, { datasetVersion: active?.version ?? null, ...(active?.catalogue ?? empty), cutoffs: active ? await cutoffs(active.version) : [] });
  });
  api.get(["/metadata", "/dataset-coverage"], async (_req, res) => {
    const active = await published();
    const rows = active ? await cutoffs(active.version) : [];
    const options = new Map(active?.catalogue.options.map(option => [option.id, option]));
    const groups = new Map<string, { year: number; authority: string; course: string; round: string; quota: string; category: string; rankType: string; count: number }>();
    for (const row of rows) {
      const option = options.get(row.optionId);
      if (!option) continue;
      const key = JSON.stringify([row.year, option.authority, option.course, option.round, option.quota, option.category, row.rankType]);
      const group = groups.get(key);
      if (group) group.count++;
      else groups.set(key, { year: row.year, authority: option.authority, course: option.course, round: option.round, quota: option.quota, category: option.category, rankType: row.rankType, count: 1 });
    }
    success(res, { status: active ? "published" : "insufficient_data", datasetVersion: active?.version ?? null, years: [...new Set(rows.map(row => row.year))].sort(), coverage: [...groups.values()] });
  });
  api.get("/colleges", async (req, res) => {
    const query = searchInput.safeParse(req.query);
    if (!query.success) return fail(res, 422, "INVALID_FILTERS", "Check college filters.");
    const { q, limit, offset, authority, course, state } = query.data;
    const active = await published();
    const data = active?.catalogue ?? empty;
    const options = new Set(data.options.filter(row => (!authority || row.authority === authority) && (!course || row.course === course)).map(row => row.collegeId));
    const matched = data.colleges.filter(row => options.has(row.id) && (!state || row.state === state) && `${row.name} ${row.city} ${row.state}`.toLowerCase().includes(q.toLowerCase())).sort((a,b) => a.name.localeCompare(b.name));
    success(res, { datasetVersion: active?.version ?? null, total: matched.length, items: matched.slice(offset, offset + limit) });
  });
  api.get("/colleges/:id", async (req, res) => {
    const active = await published();
    const college = active?.catalogue.colleges.find(row => row.id === req.params.id);
    if (!college || !active) return fail(res, 404, "COLLEGE_NOT_FOUND", "No published college matches that identifier.");
    const options = active.catalogue.options.filter(row => row.collegeId === college.id);
    const ids = new Set(options.map(row => row.id));
    success(res, { datasetVersion: active.version, college, options, cutoffs: (await cutoffs(active.version)).filter(row => ids.has(row.optionId)) });
  });
  api.get("/cutoffs", async (req, res) => {
    const query = searchInput.safeParse(req.query);
    if (!query.success) return fail(res, 422, "INVALID_FILTERS", "Check cutoff filters.");
    const params = query.data;
    const active = await published();
    const options = new Map(active?.catalogue.options.map(item => [item.id, item]));
    const colleges = new Map(active?.catalogue.colleges.map(item => [item.id, item]));
    const items = (active ? await cutoffs(active.version) : []).flatMap(row => {
      const option = options.get(row.optionId);
      const college = option && colleges.get(option.collegeId);
      if (!college || !option || (params.optionId && params.optionId !== row.optionId) || (params.year && params.year !== row.year)
        || (params.rankType && params.rankType !== row.rankType) || (params.authority && params.authority !== option.authority)
        || (params.course && params.course !== option.course) || (params.round && params.round !== option.round)
        || (params.state && params.state !== college.state) || (params.quota && params.quota !== option.quota)
        || (params.category && params.category !== option.category) || !college.name.toLowerCase().includes(params.q.toLowerCase())) return [];
      return [{ ...row, option, college }];
    });
    success(res, { datasetVersion: active?.version ?? null, total: items.length, items: items.slice(params.offset, params.offset + params.limit) });
  });
  api.post("/compare", async (req, res) => {
    const parsed = z.object({ ids: z.array(z.string().max(100)).min(1).max(4) }).strict().safeParse(req.body);
    if (!parsed.success) return fail(res, 422, "INVALID_COLLEGES", "Choose one to four published colleges.");
    const active = await published();
    const colleges = active?.catalogue.colleges.filter(row => parsed.data.ids.includes(row.id)) ?? [];
    const options = active?.catalogue.options.filter(row => colleges.some(college => college.id === row.collegeId)) ?? [];
    const keys = new Set(options.map(option => option.id));
    success(res, { datasetVersion: active?.version ?? null, colleges, options, cutoffs: active ? (await cutoffs(active.version)).filter(row => keys.has(row.optionId)) : [] });
  });
  api.get(["/fees", "/seat-matrix"], (_req, res) => {
    success(res, { status: "insufficient_data", items: [], message: "Verified fee and seat-matrix data have not been published." });
  });
  async function predict(input: PredictionInput) {
    const active = await published();
    const options = active?.catalogue.options ?? [];
    const colleges = new Map(active?.catalogue.colleges.map(college => [college.id, college]));
    const grouped = new Map<string, Dataset["cutoffs"]>();
    for (const row of active ? await cutoffs(active.version) : []) {
      const bucket = grouped.get(row.optionId);
      if (bucket) bucket.push(row);
      else grouped.set(row.optionId, [row]);
    }
    const items = options.flatMap(option => {
      const college = colleges.get(option.collegeId);
      if (!college || input.budgetPaise !== undefined || option.authority !== input.authority || option.course !== input.course
        || (input.quota && option.quota !== input.quota) || (input.round && option.round !== input.round)
        || (input.category && option.category.toLowerCase() !== input.category.toLowerCase())
        || (input.states.length && !input.states.includes(college.state)) || (input.ownership.length && !input.ownership.includes(college.ownership))
        || (input.location && !`${college.city} ${college.state}`.toLowerCase().includes(input.location.toLowerCase()))) return [];
      return [{ option, college, ...compareCutoffs(grouped.get(option.id) ?? [], input), eligibility: "unverified", annualTuitionPaise: null, intake: null }];
    });
    return {
      status: items.some(row => row.mode === "historical") ? "historical" : "insufficient_data",
      datasetVersion: active?.version ?? null, modelVersion: "historical-comparison-v1", year: input.year, rankType: input.rankType,
      total: items.length, items: items.slice(0, 100), disclaimer: guidance,
      limitation: input.budgetPaise !== undefined ? "Verified tuition is unavailable for budget filtering." : active ? null : "No reviewed official dataset has been published.",
    };
  }


  api.post("/predict", async (req, res) => {
    const result = predictionSchema.safeParse(req.body);
    if (!result.success) return fail(res, 422, "INVALID_PREDICTION", "Check the rank, year and counselling preferences.");
    success(res, await predict(result.data));
  });

  api.get("/student/history", async (req,res) => {
    const actor = await authorize(req,res,"student");
    if (!actor) return;
    const items = await db.$queryRaw`SELECT "id","datasetVersion","input","result","createdAt" FROM "NeetSavedPrediction"
      WHERE "userId"=${actor.id} ORDER BY "createdAt" DESC LIMIT 30`;
    success(res,{ items });
  });
  api.post("/student/history", async (req,res) => {
    const actor = await authorize(req,res,"student");
    if (!actor) return;
    const parsed = z.object({ consent:z.literal(true), input:predictionSchema }).strict().safeParse(req.body);
    if (!parsed.success) return fail(res,422,"INVALID_SAVE","A valid prediction and explicit consent are required.");
    const input = parsed.data.input;
    const result = await predict(input);
    if (!result.datasetVersion || result.status !== "historical") return fail(res,409,"NO_PUBLISHED_COMPARISON","There is no published comparison to save.");
    const id = randomUUID();
    const [saved] = await db.$queryRaw<{id:string;createdAt:Date}[]>`INSERT INTO "NeetSavedPrediction"
      ("id","userId","datasetVersion","input","result") VALUES (${id},${actor.id},${result.datasetVersion},${JSON.stringify(input)}::jsonb,${JSON.stringify(result)}::jsonb)
      RETURNING "id","createdAt"`;
    res.status(201).json({success:true,data:saved});
  });
  api.delete("/student/history/:id", async (req,res) => {
    const actor = await authorize(req,res,"student");
    if (!actor) return;
    const count = await db.$executeRaw`DELETE FROM "NeetSavedPrediction" WHERE "userId"=${actor.id} AND "id"=${req.params.id}`;
    if (!count) return fail(res,404,"PREDICTION_NOT_FOUND","No saved prediction matches that identifier.");
    res.sendStatus(204);
  });

  api.get("/student/shortlist", async (req,res) => {
    const actor = await authorize(req,res,"student");
    if (!actor) return;
    const profile = await db.studentProfile.findUnique({ where:{userId:actor.id} });
    const active = await published();
    const available = new Set(active?.catalogue.colleges.map(college => college.id));
    const saved = profile ? await db.savedCollege.findMany({where:{studentId:profile.id},select:{college:{select:{slug:true}}}}) : [];
    success(res,{ids:saved.map(item=>item.college.slug).filter(slug=>available.has(slug))});
  });
  api.put("/student/shortlist", async (req,res) => {
    const actor = await authorize(req,res,"student");
    if (!actor) return;
    const parsed = z.object({consent:z.literal(true),collegeId:z.string().max(100),saved:z.boolean()}).strict().safeParse(req.body);
    if (!parsed.success) return fail(res,422,"INVALID_SAVE","Choose a college and confirm account storage.");
    const {collegeId,saved} = parsed.data;
    const active = await published();
    const college = await db.college.findUnique({where:{slug:collegeId},select:{id:true}});
    if (!college || !active?.catalogue.colleges.some(item=>item.id===collegeId)) return fail(res,404,"COLLEGE_NOT_MAPPED","No active dataset and canonical directory mapping exists for this college.");
    const profile = saved ? await db.studentProfile.upsert({where:{userId:actor.id},create:{userId:actor.id,firstName:actor.name},update:{}})
      : await db.studentProfile.findUnique({where:{userId:actor.id}});
    if (profile) {
      const key = { studentId:profile.id,collegeId:college.id };
      if (saved) await db.savedCollege.upsert({where:{studentId_collegeId:key},create:key,update:{}});
      else await db.savedCollege.deleteMany({where:key});
    }
    res.sendStatus(204);
  });

  admin.get("/datasets", async (req, res) => {
    if (!await authorize(req, res, "admin")) return;
    const rows = await db.$queryRaw`SELECT "version", "checksum", "createdAt", "approvedAt" FROM "NeetDataset" ORDER BY "createdAt" DESC LIMIT 100`;
    success(res, { activeVersion: (await published())?.version ?? null, items: rows });
  });
  admin.get("/datasets/:version", async (req,res) => {
    if (!await authorize(req,res,"admin")) return;
    const [staged] = await db.$queryRaw<Published[]>`SELECT "version", "catalogue" FROM "NeetDataset" WHERE "version"=${req.params.version}`;
    if (!staged) return fail(res,404,"DATASET_NOT_FOUND","No matching staged dataset.");
    const rows = await cutoffs(staged.version);
    const documents = [...new Map(rows.map(row => [row.sourceSha256, { url: row.sourceUrl, sha256: row.sourceSha256 }])).values()];
    success(res, { version: staged.version, collegeCount: staged.catalogue.colleges.length, optionCount: staged.catalogue.options.length, cutoffCount: rows.length, years: [...new Set(rows.map(row => row.year))].sort(), documents, cutoffPreview: rows.slice(0,25) });
  });
  admin.post("/datasets", async (req,res,next) => {
    const actor = await authorize(req,res,"admin");
    if (!actor) return;
    res.locals.neetStager = actor;
    next();
  }, json({limit:"32mb"}), async (req,res) => {
    const actor = res.locals.neetStager as NonNullable<Awaited<ReturnType<PortalAuthorization>>>;
    const parsed = datasetSchema.safeParse(req.body);
    if (!parsed.success) return fail(res,422,"INVALID_DATASET",parsed.error.issues.slice(0,5).map(issue => issue.message).join("; "));
    const { version, colleges, options, cutoffs } = parsed.data;
    const order = <T>(rows: T[]) => [...rows].sort((a,b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
    const checksum = createHash("sha256").update(JSON.stringify({ colleges:order(colleges), options:order(options), cutoffs:order(cutoffs) })).digest("hex");
    const outcome = await db.$transaction(async tx => {
      const changed = await tx.$executeRaw`INSERT INTO "NeetDataset" ("version","checksum","catalogue","stagedBy")
        VALUES (${version},${checksum},${JSON.stringify({ colleges, options })}::jsonb,${actor.id}) ON CONFLICT DO NOTHING`;
      if (!changed) {
        const [existing] = await tx.$queryRaw<{version:string;checksum:string}[]>`SELECT "version","checksum" FROM "NeetDataset" WHERE "version"=${version} OR "checksum"=${checksum} LIMIT 1`;
        return existing?.checksum === checksum ? { version:existing.version, repeated:true } : null;
      }
      await tx.$executeRaw`INSERT INTO "NeetCutoff" ("datasetVersion","optionId","year","rankType","openingRank","closingRank","sourceUrl","sourceSha256")
        SELECT ${version}, r.* FROM jsonb_to_recordset(${JSON.stringify(cutoffs)}::jsonb)
        AS r("optionId" text,"year" integer,"rankType" text,"openingRank" integer,"closingRank" integer,"sourceUrl" text,"sourceSha256" text)`;
      return { version, repeated:false };
    });
    if (!outcome) return fail(res,409,"VERSION_CONFLICT","Use a new version for changed records.");
    res.status(outcome.repeated ? 200 : 201).json({ success:true,data:{ ...outcome, status:"staged" } });
  });
  admin.post("/datasets/approve", parseRequest, async (req,res) => {
    const actor = await authorize(req,res,"admin");
    if (!actor) return;
    if (actor.role !== "SUPER_ADMIN") return fail(res,403,"PERMISSION_DENIED","Super administrator approval is required.");
    const parsed = versionInput.extend({ reviewedSourceDocuments: z.literal(true) }).safeParse(req.body);
    if (!parsed.success) return fail(res,422,"REVIEW_REQUIRED","Confirm review of the official source documents.");
    const { version } = parsed.data;
    const approved = await db.$transaction(async tx => {
      const count = await tx.$executeRaw`UPDATE "NeetDataset" SET "approvedAt"=CURRENT_TIMESTAMP,"approvedBy"=${actor.id}
        WHERE "version"=${version} AND "approvedAt" IS NULL AND "stagedBy"<>${actor.id}`;
      if (count) await tx.auditLog.create({ data:{ actorId:actor.id, action:"NEET_DATASET_APPROVE", resourceType:"NeetDataset", resourceId:version } });
      return count;
    });
    if (!approved) return fail(res,409,"APPROVAL_CONFLICT","A different super administrator must review a staged version before approval.");
    success(res,{ version,status:"approved" });
  });
  admin.post(["/datasets/publish","/datasets/rollback"], parseRequest, async (req,res) => {
    const actor = await authorize(req,res,"admin");
    if (!actor) return;
    if (actor.role !== "SUPER_ADMIN") return fail(res,403,"PERMISSION_DENIED","Super administrator publication is required.");
    const parsed = versionInput.safeParse(req.body);
    if (!parsed.success) return fail(res,422,"INVALID_VERSION","Choose an approved version.");
    const { version } = parsed.data;
    const action = req.path.endsWith("/rollback") ? "NEET_DATASET_ROLLBACK" : "NEET_DATASET_PUBLISH";
    const published = await db.$transaction(async tx => {
      const count = await tx.$executeRaw`INSERT INTO "NeetPublication" ("id","version","updatedAt")
        SELECT 1,"version",CURRENT_TIMESTAMP FROM "NeetDataset" WHERE "version"=${version} AND "approvedAt" IS NOT NULL
        ON CONFLICT ("id") DO UPDATE SET "version"=EXCLUDED."version","updatedAt"=EXCLUDED."updatedAt"`;
      if (count) await tx.auditLog.create({ data:{ actorId:actor.id,action,resourceType:"NeetDataset",resourceId:version } });
      return count;
    });
    if (!published) return fail(res,409,"VERSION_NOT_APPROVED","Only approved versions can be published or restored.");
    success(res,{ version,status:"published" });
  });
}
