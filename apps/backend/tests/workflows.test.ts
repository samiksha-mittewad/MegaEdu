import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const origin = "http://localhost:3000";
const mailpit = process.env.TEST_MAILPIT_URL ?? "http://127.0.0.1:8025";
const suffix = randomUUID();
const password = "Local-test-password-123!";
const nextPassword = "Replacement-local-password-123!";
const email = (role: string) => `${role}-${suffix}@example.test`;
const auth = "/api/auth";
const portal = "/api/v1/portal";
const records = "/api/v1/records";
const profile = { city: "Test city", state: "Test state", examName: "NEET", marksPercent: 72 };
const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");

async function message(recipient: string, subject: string): Promise<string> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const search = new URL("/api/v1/search", mailpit);
    search.searchParams.set("query", `to:${recipient}`);
    const listing = await fetch(search);
    if (!listing.ok) throw new Error("Mailpit search failed");
    const { messages } = await listing.json() as { messages: { ID: string; Subject: string }[] };
    const match = messages.find(item => item.Subject === subject);
    if (match) {
      const detail = await fetch(new URL(`/api/v1/message/${match.ID}`, mailpit));
      if (!detail.ok) throw new Error("Mailpit message lookup failed");
      return (await detail.json() as { Text: string }).Text;
    }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error("Expected test email was not delivered");
}

describe.runIf(process.env.RUN_DB_TESTS === "1")("portal workflows with PostgreSQL and Mailpit", () => {
  let db: PrismaClient;
  let api: ReturnType<typeof request>;
  let directory: string;
  const createdLeads: string[] = [];
  let studentCookie: string;
  let otherCookie: string;
  let adminCookie: string;
  let counsellorCookie: string;

  let requestNumber = 0;
  function post(path: string, body: object, cookie = "") {
    return api.post(path).set("Origin", origin).set("X-Forwarded-For", `192.0.2.${++requestNumber}`).set("Cookie", cookie).send(body);
  }

  function cookies(response: { headers: Record<string, string | string[]> }) {
    const values = response.headers["set-cookie"];
    return (Array.isArray(values) ? values : []).map(value => value.split(";")[0]).join("; ");
  }

  async function signup(recipient: string) {
    await post(auth + "/student/sign-up/email", {
      name: "Test fixture", email: recipient, password, mobile: "9000000000", consent: true, callbackURL: "/login",
    }).expect(200);
  }

  async function verify(recipient: string) {
    const body = await message(recipient, "Verify your MEGA'S Education email");
    const url = new URL(body.trim());
    await api.get(url.pathname + url.search).expect(302);
  }

  async function loginStudent(recipient: string, credential = password) {
    return cookies(await post(auth + "/student/sign-in/email", { email: recipient, password: credential }).expect(200));
  }

  async function loginStaff(role: "ADMIN" | "COUNSELLOR") {
    const recipient = email(role.toLowerCase());
    const id = randomUUID();
    await db.user.create({ data: {
      id, name: "Staff fixture", role, email: recipient, emailVerified: true, twoFactorEnabled: true,
      accounts: { create: { id: randomUUID(), providerId: "credential", accountId: id, password: await hashPassword(password) } },
    } });
    const pending = await post(auth + "/staff/sign-in/email", { email: recipient, password }).expect(200);
    expect(pending.body.twoFactorRedirect).toBe(true);
    const pendingCookie = cookies(pending);
    await api.get(portal + "/admin").set("Cookie", pendingCookie).expect(401);
    await post(auth + "/staff/two-factor/send-otp", {}, pendingCookie).expect(200);
    const code = (await message(recipient, "MEGA'S Education staff sign-in code")).trim();
    expect(code).toMatch(/^\d{6}$/);
    return cookies(await post(auth + "/staff/two-factor/verify-otp", { code, trustDevice: false }, pendingCookie).expect(200));
  }

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to the isolated development database");
    directory = await mkdtemp(join(tmpdir(), "megas-records-test-"));
    process.env.STUDENT_DOCUMENT_DIR = directory;
    process.env.FRONTEND_URL = origin;
    process.env.SESSION_SECRET = randomUUID();
    process.env.STAFF_AUTH_SECRET = randomUUID();
    db = new PrismaClient();
    api = request((await import("../src/app.js")).app);
  });

  afterAll(async () => {
    if (db) {
      if (createdLeads.length) await db.lead.deleteMany({ where: { id: { in: createdLeads } } });
      await db.user.deleteMany({ where: { email: { endsWith: `-${suffix}@example.test` } } });
      await db.$disconnect();
    }
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("reports PostgreSQL readiness and keeps liveness independent", async () => {
    await api.get("/health").expect(200);
    await api.get("/ready").expect(200, { success: true, data: { status: "ready" } });
  });

  it("validates the enquiry and persists trimmed messages or null", async () => {
    const input = { name: "Enquiry fixture", email: email("lead"), phone: "9000000000", exam: "NEET" };
    await post("/api/v1/enquiries", { ...input, message: "x".repeat(1001) }).expect(422);
    for (const [payload, expected] of [[{ message: "  Please call back  " }, "Please call back"], [{}, null]] as const) {
      const response = await post("/api/v1/enquiries", { ...input, ...payload }).expect(201);
      const id = response.body.data.reference;
      createdLeads.push(id);
      expect((await db.lead.findUniqueOrThrow({ where: { id } })).message).toBe(expected);
    }
  });

  it("requires verification before student login and isolates staff and student sessions", async () => {
    const first = email("student");
    await signup(first);
    await post(auth + "/student/sign-in/email", { email: first, password }).expect(403);
    await verify(first);
    studentCookie = await loginStudent(first);
    await signup(email("other"));
    await verify(email("other"));
    otherCookie = await loginStudent(email("other"));
    await post(auth + "/staff/sign-in/email", { email: first, password }).expect(401);
    await api.get(portal + "/student").expect(401);
    await api.get(portal + "/student").set("Cookie", studentCookie).expect(200);
    await api.get(portal + "/admin").set("Cookie", studentCookie).expect(401);
    await api.get(records + "/admin/students").set("Cookie", studentCookie).expect(401);
  });

  it("requires staff OTP and rejects mismatched portal roles", async () => {
    adminCookie = await loginStaff("ADMIN");
    counsellorCookie = await loginStaff("COUNSELLOR");
    const shell = await api.get(portal + "/admin").set("Cookie", adminCookie).expect(200);
    expect(shell.body.daily).toBeNull();
    const daily = await api.get(portal + "/admin?dashboard=1").set("Cookie", adminCookie).expect(200);
    expect(daily.body.daily.metrics).toMatchObject({ "New enquiries": expect.any(Number), "Follow-ups due today": expect.any(Number), "Consultancy payments to verify": expect.any(Number) });
    expect(daily.body.daily.metrics).not.toHaveProperty("Active communities");
    await api.get(portal + "/admin?dashboard=1").set("Cookie", counsellorCookie).expect(403);
    const studentShell = await api.get(portal + "/student?dashboard=1").set("Cookie", studentCookie).expect(200);
    expect(studentShell.body.daily).toBeNull();
    await api.get(portal + "/student").set("Cookie", adminCookie).expect(401);
    await api.get(portal + "/admin").set("Cookie", counsellorCookie).expect(403);
    await api.get(portal + "/counsellor").set("Cookie", counsellorCookie).expect(200);
  });

  it("validates profile writes, requires the site origin and scopes data to its owner", async () => {
    await api.put(records + "/student/profile").set("Cookie", studentCookie).send(profile).expect(403);
    const write = (body: object) => api.put(records + "/student/profile").set("Origin", origin).set("Cookie", studentCookie).send(body);
    await write({ ...profile, marksPercent: 101 }).expect(422);
    await write(profile).expect(204);
    await api.get(records + "/student/profile").set("Cookie", studentCookie).expect(200, { ...profile, documents: [] });
    await api.get(records + "/student/profile").set("Cookie", otherCookie).expect(200, "null");
  });

  it("validates PDF uploads and authorizes downloads by owner or admin", async () => {
    const upload = (file: Buffer) => api.post(records + "/student/documents").set("Origin", origin)
      .set("Cookie", studentCookie).set("Content-Type", "application/pdf").set("X-File-Name", "fixture.pdf").send(file);
    await upload(Buffer.from("invalid")).expect(422);
    await upload(Buffer.alloc(8 * 1024 * 1024 + 1)).expect(413);
    await upload(pdf).expect(201);
    const response = await api.get(records + "/student/profile").set("Cookie", studentCookie).expect(200);
    const id = response.body.documents[0].id as string;
    const studentDocument = records + "/student/documents/" + id;
    const adminDocument = records + "/admin/documents/" + id;
    await api.get(studentDocument).expect(401);
    await api.get(studentDocument).set("Cookie", otherCookie).expect(404);
    await api.get(adminDocument).set("Cookie", counsellorCookie).expect(403);
    for (const [path, cookie] of [[studentDocument, studentCookie], [adminDocument, adminCookie]]) {
      await api.get(path).set("Cookie", cookie).expect("Cache-Control", "private, no-store")
        .expect("Content-Disposition", /attachment/).expect(200);
    }
  });

  it("revokes student sessions after password recovery and logout", async () => {
    const recipient = email("student");
    await post(auth + "/student/request-password-reset", { email: recipient, redirectTo: "/reset-password" }).expect(200);
    const link = new URL((await message(recipient, "Reset your MEGA'S Education password")).trim());
    const redirect = await api.get(link.pathname + link.search).expect(302);
    const token = new URL(redirect.headers.location, origin).searchParams.get("token");
    expect(token).toBeTruthy();
    await post(auth + "/student/reset-password", { token, newPassword: nextPassword }).expect(200);
    await api.get(portal + "/student").set("Cookie", studentCookie).expect(401);
    const newSession = await loginStudent(recipient, nextPassword);
    await post(auth + "/student/sign-out", {}, newSession).expect(200);
    await api.get(portal + "/student").set("Cookie", newSession).expect(401);
  });
});
