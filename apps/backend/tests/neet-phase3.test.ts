import { randomUUID } from "node:crypto";
import express from "express";
import request from "supertest";
import { PrismaClient } from "@prisma/client";
import { afterAll, describe, expect, it } from "vitest";
import type { PortalAuthorization } from "../src/authorization.js";
import { mountNeet } from "../src/modules/neet/routes.js";
import { datasetSchema } from "../src/modules/neet/schema.js";

const cutoff = (year: number, rankType: "AIR" | "State merit rank", close: number) => ({
  optionId: "qa-option", year, rankType, openingRank: 1, closingRank: close,
  sourceUrl: "https://mcc.nic.in/archive-ug/", sourceSha256: "a".repeat(64),
});
const sample = {
  version: "qa-test-neet",
  colleges: [{ id:"qa-college", name:"Isolated test fixture", city:"QA", state:"Maharashtra", ownership:"Government" }],
  options: [{ id:"qa-option", collegeId:"qa-college", authority:"MCC", course:"MBBS", quota:"All India", category:"Open", round:"Round 1" }],
  cutoffs: [cutoff(2024,"AIR",100),cutoff(2025,"AIR",200),cutoff(2025,"State merit rank",900)],
};

describe("Historical cutoff validation", () => {
  it("validates provenance, unique cohorts and opening/closing invariants", () => {
    expect(datasetSchema.safeParse(sample).success).toBe(true);
    expect(datasetSchema.safeParse({...sample,cutoffs:[...sample.cutoffs,sample.cutoffs[0]]}).success).toBe(false);
    expect(datasetSchema.safeParse({...sample,cutoffs:[{...sample.cutoffs[0],openingRank:101}]}).success).toBe(false);
    expect(datasetSchema.safeParse({...sample,cutoffs:[{...sample.cutoffs[0],sourceUrl:"https://mcc.nic.in.example.test/"}]}).success).toBe(false);
  });
});

describe.runIf(process.env.RUN_NEET_DB_TESTS === "1")("NEET PostgreSQL publication", () => {
  const db = new PrismaClient();
  const app = express();
  const actors = { stage:randomUUID(), reviewer:randomUUID(), student:randomUUID(), other:randomUUID() };
  const suffix = randomUUID();
  const version = "qa-" + suffix;
  const alternate = "qa-restore-" + suffix;
  const auth: PortalAuthorization = async (req,res,portal) => {
    const key = req.get("X-Test-Actor") as keyof typeof actors;
    if (!Object.hasOwn(actors,key)) { res.sendStatus(401); return; }
    const role = key === "stage" ? "ADMIN" : key === "reviewer" ? "SUPER_ADMIN" : "STUDENT";
    if ((portal === "student") !== (role === "STUDENT")) { res.sendStatus(403); return; }
    return { id:actors[key],name:"QA",email:"unused@example.test",role,emailVerified:true,twoFactorEnabled:true };
  };
  mountNeet(app,db,auth);
  const api = request(app);
  const admin = "/api/v1/admin/neet/datasets";
  const root = "/api/v1/neet";

  afterAll(async () => {
    await db.$executeRaw`DELETE FROM "NeetPublication" WHERE "version" IN (${version}, ${alternate})`;
    await db.user.deleteMany({where:{id:{in:Object.values(actors)}}});
    await db.$executeRaw`DELETE FROM "NeetCutoff" WHERE "datasetVersion" IN (${version}, ${alternate})`;
    await db.$executeRaw`DELETE FROM "NeetDataset" WHERE "version" IN (${version}, ${alternate})`;
    await db.$disconnect();
  });

  it("stages privately, independently approves, publishes, serves and rolls back", async () => {
    const initial = await api.get(root+"/metadata").expect(200);
    expect(initial.body.data.status).toBe("insufficient_data");
    await db.user.createMany({data:Object.entries(actors).map(([name,id])=>({id,name,email:`${name}-${suffix}@example.test`,role:name==="reviewer" ? "SUPER_ADMIN" : name==="stage" ? "ADMIN" : "STUDENT"}))});
    await api.post(admin).send({...sample,version}).expect(401);
    await api.post(admin).set("X-Test-Actor","stage").send({...sample,version}).expect(201);
    await api.post(admin).set("X-Test-Actor","stage").send({...sample,version}).expect(200);
    await api.post(admin+"/publish").set("X-Test-Actor","reviewer").send({version}).expect(409);
    const staged = await api.get(root+"/catalogue").expect(200);
    expect(staged.body.data.colleges).toEqual([]);
    await api.post(admin+"/approve").set("X-Test-Actor","stage").send({version,reviewedSourceDocuments:true}).expect(403);
    await api.post(admin+"/approve").set("X-Test-Actor","reviewer").send({version,reviewedSourceDocuments:true}).expect(200);
    await api.post(admin+"/publish").set("X-Test-Actor","reviewer").send({version}).expect(200);
    const published = await api.get(root+"/catalogue").expect(200);
    expect(published.body.data.cutoffs).toContainEqual(expect.objectContaining({ closingRank: 200, rankType: "AIR" }));
    await api.post(root+"/predict").send({}).expect(404);
    await api.get(root+"/student/history").set("X-Test-Actor","student").expect(404);
    await api.post(root+"/student/history").set("X-Test-Actor","student").send({}).expect(404);
    await api.delete(root+"/student/history/obsolete").set("X-Test-Actor","student").expect(404);
    await api.post(admin).set("X-Test-Actor","stage").send({...sample,version:alternate,cutoffs:[...sample.cutoffs,cutoff(2026,"AIR",300)]}).expect(201);
    await api.post(admin+"/approve").set("X-Test-Actor","reviewer").send({version:alternate,reviewedSourceDocuments:true}).expect(200);
    await api.post(admin+"/publish").set("X-Test-Actor","reviewer").send({version:alternate}).expect(200);
    await api.post(admin+"/rollback").set("X-Test-Actor","reviewer").send({version}).expect(200);
    const restored = await api.get(root+"/metadata").expect(200);
    expect(restored.body.data.datasetVersion).toBe(version);
    expect(await db.auditLog.count({where:{actorId:actors.reviewer,action:"NEET_DATASET_ROLLBACK"}})).toBe(1);
  });
});
