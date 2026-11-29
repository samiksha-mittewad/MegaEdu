import { randomUUID } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { Router, type Express, type Request, type Response } from "express";
import { z } from "zod";
import type { Portal, PortalAuthorization } from "../../authorization.js";
import { activeCounsellor } from "../crm/scheduling.js";
import { audit, balance, checkService, serviceCapacity, verified, verifyPayment } from "./ledger.js";
import { agreementSchema, allocationsFor, amount, CommercialError, conflict, date, description, discountInput, id, instalmentInput, invalid, missing, money, packageSchema, paymentInput, percentPaise, slug, title } from "./rules.js";

type Actor = NonNullable<Awaited<ReturnType<PortalAuthorization>>>;
const commercial = { packageVersionId: { not: null } } as const;
const activeAssignment = (userId: string) => ({ assignments: { some: { endedAt: null, counsellor: { ...activeCounsellor, userId } } } });
const moneyFields = { id: true, status: true, paidAt: true, method: true, amountPaise: true, receiptNumber: true,
  refunds: { select: { amountPaise: true, createdAt: true } } } as const;
const publication = { active: true, publicationStatus: "PUBLISHED" } as const;
const options = { orderBy: { version: "desc" }, take: 1, select: { id: true, version: true, snapshot: true } } as const;
const serialRange = z.object({ from: date, until: date }).refine(input => input.from < input.until && input.until.getTime() - input.from.getTime() <= 366 * 86_400_000);

export function mountCommercial(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  const serial = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) => db.$transaction(work, { isolationLevel: "Serializable" });
  function protectedRouter(portal: Portal, prefix: string) {
    const router = Router();
    app.use(prefix, router);
    const route = (handler: (req: Request, res: Response, actor: Actor) => Promise<unknown>) => async (req: Request, res: Response) => {
      const actor = await authorize(req, res, portal);
      if (!actor) return;
      try { await handler(req, res, actor); }
      catch (error) {
        const handled = error instanceof CommercialError ? error : error instanceof z.ZodError ? invalid(error.issues[0]?.message ?? "Invalid fields.")
          : error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034", "P2025"].includes(error.code) ? conflict("This operation conflicts with an existing record. Refresh and retry.") : undefined;
        if (!handled) throw error;
        res.status(handled.status).json({ error: { message: handled.message } });
      }
    };
    return { router, route };
  }
  const office = protectedRouter("admin", "/api/v1/admin/commercial");
  const student = protectedRouter("student", "/api/v1/student/commercial");
  const staff = protectedRouter("counsellor", "/api/v1/counsellor/commercial");
  const getPlan = async (client: Prisma.TransactionClient, planId: string, scope?: Prisma.StudentProfileWhereInput) => {
    const plan = await client.studentPlan.findFirst({ where: { ...commercial, id: planId, student: scope },
      select: { id: true, studentId: true, startsAt: true, validityEndsAt: true, enrolmentStatus: true, agreement: true, packageVersion: { select: { version: true } } } });
    if (!plan) throw missing();
    return plan;
  };

  app.get("/api/v1/public/packages", async (_req, res) => {
    const rows = await db.counsellingPlan.findMany({ where: publication, select: { versions: options }, take: 500 });
    const entries = rows.flatMap(row => {
      const version = row.versions[0];
      const parsed = packageSchema.safeParse(version?.snapshot);
      return parsed.success && parsed.data.public ? [{ ...parsed.data, version: version.version }] : [];
    });
    res.json(entries.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)));
  });
  office.router.get("/packages", office.route(async (_req, res) => {
    res.json(await db.counsellingPlan.findMany({ where: { commercialDraft: { not: Prisma.DbNull } },
      select: { id: true, slug: true, name: true, active: true, publicationStatus: true, commercialDraft: true, versions: options, _count: { select: { studentPlans: true } } },
      orderBy: { updatedAt: "desc" }, take: 250 }));
  }));
  office.router.put("/packages", office.route(async (req, res, actor) => {
    const data = packageSchema.parse(req.body);
    await serial(async tx => {
      const current = await tx.counsellingPlan.findUnique({ where: { slug: data.slug }, select: { id: true, active: true, commercialDraft: true } });
      if (current && (!current.active || current.commercialDraft === null)) throw conflict("Use a new slug for archived or legacy packages.");
      const fields = { name: data.name, stream: data.stream, description: data.description, pricePaise: data.pricePaise,
        sessions: data.sessions, validityDays: data.validityDays, commercialDraft: data };
      const plan = await tx.counsellingPlan.upsert({ where: { slug: data.slug }, create: { ...fields, slug: data.slug }, update: fields, select: { id: true } });
      await audit(tx, actor.id, "COMMERCIAL_DRAFT_SAVED", "CounsellingPlan", plan.id);
    });
    res.sendStatus(204);
  }));
  office.router.post("/packages/:slug/:action", office.route(async (req, res, actor) => {
    const params = z.object({ slug, action: z.enum(["publish", "unpublish", "archive"]) }).parse(req.params);
    if (params.action === "publish") z.object({ approved: z.literal(true) }).strict().parse(req.body);
    await serial(async tx => {
      const plan = await tx.counsellingPlan.findUnique({ where: { slug: params.slug }, select: { id: true, active: true, commercialDraft: true, versions: options } });
      if (!plan?.active || plan.commercialDraft === null) throw missing();
      if (params.action === "publish") {
        const snapshot = packageSchema.parse(plan.commercialDraft);
        await tx.packageVersion.create({ data: { planId: plan.id, version: (plan.versions[0]?.version ?? 0) + 1, snapshot } });
      }
      await tx.counsellingPlan.update({ where: { id: plan.id }, data: {
        active: params.action !== "archive", publicationStatus: params.action === "publish" ? "PUBLISHED" : params.action === "archive" ? "ARCHIVED" : "DRAFT",
      } });
      await audit(tx, actor.id, "COMMERCIAL_PACKAGE_" + params.action.toUpperCase(), "CounsellingPlan", plan.id);
    });
    res.sendStatus(204);
  }));
  office.router.get("/students", office.route(async (req, res) => {
    const q = z.string().trim().max(100).default("").parse(req.query.q);
    const match = { contains: q, mode: "insensitive" as const };
    res.json(await db.studentProfile.findMany({ where: q ? { OR: [{ firstName: match }, { lastName: match }, { user: { email: match } }] } : undefined,
      select: { id: true, firstName: true, lastName: true }, orderBy: [{ firstName: "asc" }, { id: "asc" }], take: 35 }));
  }));
  const enrolment = z.object({ requestKey: z.uuid(), studentId: id, planId: id, versionId: id, startsAt: date, termsAcceptance: title,
    customConditions: z.string().trim().max(3000).default(""), customFeePaise: money.optional(),
    discount: discountInput.optional(), taxBasisPoints: z.number().int().min(0).max(10000).default(0),
    instalments: z.array(instalmentInput).max(36).default([]), equalDueDates: z.array(date).max(36).default([]) }).strict()
    .refine(input => !input.instalments.length || !input.equalDueDates.length, "Choose equal or custom instalments.");
  office.router.post("/enrolments", office.route(async (req, res, actor) => {
    const input = enrolment.parse(req.body);
    const result = await serial(async tx => {
      const duplicate = await tx.studentPlan.findUnique({ where: { enrolmentKey: input.requestKey }, select: { id: true, studentId: true, packageVersionId: true } });
      if (duplicate) {
        if (duplicate.studentId !== input.studentId || duplicate.packageVersionId !== input.versionId) throw conflict("The request key is already used.");
        return { id: duplicate.id };
      }
      const plan = await tx.counsellingPlan.findFirst({ where: { id: input.planId, ...publication }, select: { versions: options } });
      if (plan?.versions[0]?.id !== input.versionId) throw conflict("Choose the currently approved package version.");
      const snapshot = packageSchema.parse(plan.versions[0].snapshot);
      const profile = await tx.studentProfile.findUnique({ where: { id: input.studentId }, select: { firstName: true, lastName: true } });
      if (!profile) throw missing();
      if (input.customFeePaise !== undefined && !input.customConditions) throw invalid("Document the approved custom fee conditions.");
      const pricePaise = input.customFeePaise ?? snapshot.pricePaise;
      const discountPaise = input.discount?.fixedPaise ?? percentPaise(pricePaise, input.discount?.basisPoints ?? 0);
      if (discountPaise > pricePaise) throw invalid("The discount exceeds the agreed price.");
      const taxPaise = percentPaise(pricePaise - discountPaise, input.taxBasisPoints);
      const agreedFeePaise = pricePaise - discountPaise + taxPaise;
      const count = input.equalDueDates.length;
      if (count && count > agreedFeePaise) throw invalid("The fee is too small for this instalment schedule.");
      const dates = [...input.equalDueDates].sort((a, b) => +a - +b);
      const instalments = count ? dates.map((dueAt, index) => ({
        dueAt, amountPaise: Math.floor(agreedFeePaise / count) + (index < agreedFeePaise % count ? 1 : 0),
      })) : input.instalments.length || !agreedFeePaise ? input.instalments : [{ dueAt: input.startsAt, amountPaise: agreedFeePaise }];
      if (instalments.reduce((sum, item) => sum + item.amountPaise, 0) !== agreedFeePaise) throw invalid("Instalments must sum to the payable fee.");
      const agreement = { package: snapshot, studentName: [profile.firstName, profile.lastName].filter(Boolean).join(" "), approverId: actor.id,
        termsAcceptance: input.termsAcceptance, customConditions: input.customConditions, pricePaise, discountPaise, discountReason: input.discount?.reason ?? "", taxBasisPoints: input.taxBasisPoints, taxPaise };
      agreementSchema.parse(agreement);
      const row = await tx.studentPlan.create({ data: {
        studentId: input.studentId, planId: input.planId, packageVersionId: input.versionId, agreement, agreedFeePaise,
        startsAt: input.startsAt, validityEndsAt: new Date(input.startsAt.getTime() + snapshot.validityDays * 86_400_000),
        enrolmentKey: input.requestKey, instalments: { create: [...instalments].sort((a, b) => +a.dueAt - +b.dueAt).map((item, position) => ({ ...item, position })) },
      }, select: { id: true } });
      await audit(tx, actor.id, "COMMERCIAL_ENROLLED", "StudentPlan", row.id);
      await tx.studentNotification.create({ data: { studentId: input.studentId, kind: "COMMERCIAL_PLAN_UPDATED" } });
      return row;
    });
    res.status(201).json(result);
  }));

  const list = (portal: "admin" | "student" | "counsellor") => async (req: Request, res: Response, actor: Actor) => {
    const key = z.object({ studentId: id.optional(), page: z.coerce.number().int().min(1).max(2000).default(1) }).parse(req.query);
    const scope = portal === "student" ? { userId: actor.id } : portal === "counsellor" ? activeAssignment(actor.id) : undefined;
    const rows = await db.studentPlan.findMany({ where: { ...commercial, student: scope, studentId: key.studentId },
      select: { id: true, startsAt: true, validityEndsAt: true, enrolmentStatus: true, student: { select: { firstName: true, lastName: true } },
        packageVersion: { select: { snapshot: true, version: true } } },
      orderBy: [{ startsAt: "desc" }, { id: "desc" }], skip: (key.page - 1) * 25, take: 25 });
    res.json(rows.map(({ packageVersion, ...row }) => ({ ...row, name: packageSchema.parse(packageVersion?.snapshot).name, version: packageVersion?.version })));
  };
  office.router.get("/enrolments", office.route(list("admin")));
  student.router.get("/enrolments", student.route(list("student")));
  staff.router.get("/enrolments", staff.route(list("counsellor")));
  const detail = (portal: "admin" | "student" | "counsellor") => async (req: Request, res: Response, actor: Actor) => {
    const planId = id.parse(req.params.id);
    const scope = portal === "student" ? { userId: actor.id } : portal === "counsellor" ? activeAssignment(actor.id) : undefined;
    const body = await db.$transaction(async tx => {
      const plan = await getPlan(tx, planId, scope);
      const snapshot = agreementSchema.parse(plan.agreement);
      const session = await serviceCapacity(tx, planId, "session");
      const usage = await tx.planUsage.findMany({ where: { studentPlanId: planId }, orderBy: { createdAt: "desc" }, take: 100,
        select: { id: true, benefitKey: true, quantity: true, createdAt: true, reversedAt: true, meeting: { select: { status: true, startsAt: true } } } });
      const counsellor = await tx.counsellorAssignment.findFirst({ where: { studentId: plan.studentId, endedAt: null, counsellor: activeCounsellor },
        orderBy: { assignedAt: "desc" }, select: { counsellor: { select: { displayName: true } } } });
      const packageView = { name: snapshot.package.name, benefits: snapshot.package.benefits, terms: snapshot.package.terms,
        termsVersion: snapshot.package.termsVersion, appointmentBenefits: snapshot.package.appointmentBenefits, exclusions: snapshot.package.exclusions };
      const publicPart = { id: plan.id, studentId: plan.studentId, version: plan.packageVersion?.version, startsAt: plan.startsAt, validityEndsAt: plan.validityEndsAt,
        status: plan.enrolmentStatus, package: packageView, counsellor: counsellor?.counsellor.displayName, usage,
        sessions: { capacity: session.capacity, consumed: session.consumed, reserved: session.reserved },
      };
      if (portal === "counsellor") return publicPart;
      const payments = await tx.payment.findMany({ where: { studentPlanId: planId, requestKey: { not: null } }, select: { ...moneyFields, providerReference: portal === "admin" }, orderBy: { createdAt: "desc" }, take: 100 });
      const amendments = await tx.planAmendment.findMany({ where: { studentPlanId: planId }, orderBy: { createdAt: "desc" },
        select: { id: true, description: true, extraSessions: true, addedPaise: true, previousExpiry: true, newExpiry: true, createdAt: true }, take: 100 });
      const { contracted, due, credits, writeOffs, gross, refunds, net, outstanding, instalments } = session.ledger;
      return { ...publicPart, agreement: { pricePaise: snapshot.pricePaise, discountPaise: snapshot.discountPaise, discountReason: snapshot.discountReason,
        taxPaise: snapshot.taxPaise, customConditions: snapshot.customConditions, termsAcceptance: snapshot.termsAcceptance },
        contracted, due, credits, writeOffs, gross, refunds, net, outstanding, instalments, amendments,
        payments: payments.map(payment => ({ ...payment, receiptNumber: payment.receiptNumber?.toString() ?? null })),
      };
    }, { isolationLevel: "RepeatableRead" });
    res.json(body);
  };
  office.router.get("/enrolments/:id", office.route(detail("admin")));
  student.router.get("/enrolments/:id", student.route(detail("student")));
  staff.router.get("/enrolments/:id", staff.route(detail("counsellor")));

  office.router.patch("/enrolments/:id/status", office.route(async (req, res, actor) => {
    const planId = id.parse(req.params.id);
    const { status } = z.object({ status: z.enum(["ACTIVE", "PAUSED", "COMPLETED", "CANCELLED"]) }).strict().parse(req.body);
    await serial(async tx => {
      const plan = await getPlan(tx, planId);
      if (plan.enrolmentStatus === status) return;
      const transitions: Record<string, string[]> = { PENDING: ["ACTIVE", "CANCELLED"], ACTIVE: ["PAUSED", "COMPLETED", "CANCELLED"], PAUSED: ["ACTIVE", "CANCELLED"] };
      if (!transitions[plan.enrolmentStatus]?.includes(status)) throw conflict("This agreement cannot move to that state.");
      if (status === "ACTIVE") {
        const ledger = await balance(tx, planId);
        if ((ledger.instalments.find(item => item.position === 0)?.outstanding ?? 0) > 0 || plan.validityEndsAt && plan.validityEndsAt <= new Date()) throw conflict("Activation requires an unexpired agreement and verified deposit.");
      }
      if (status === "CANCELLED" || status === "COMPLETED") {
        if (await tx.planUsage.count({ where: { studentPlanId: planId, reversedAt: null, meeting: { status: "SCHEDULED" } } })) throw conflict("Resolve scheduled package appointments first.");
        if (status === "COMPLETED" && (await balance(tx, planId)).outstanding !== 0) throw conflict("Settle the balance before closing the agreement.");
      }
      await tx.studentPlan.update({ where: { id: planId }, data: { enrolmentStatus: status } });
      await audit(tx, actor.id, "COMMERCIAL_ENROLMENT_" + status, "StudentPlan", planId);
      await tx.studentNotification.create({ data: { studentId: plan.studentId, kind: "COMMERCIAL_PLAN_UPDATED" } });
    });
    res.sendStatus(204);
  }));

  const submitPayment = (self: boolean) => async (req: Request, res: Response, actor: Actor) => {
    const planId = id.parse(req.params.id);
    const input = paymentInput.parse(req.body);
    if (input.paidAt > new Date()) throw invalid("Payment date must be in the past or today.");
    const providerReference = input.providerReference ? input.method + ":" + input.providerReference.toLowerCase() : null;
    const row = await serial(async tx => {
      const plan = await getPlan(tx, planId, self ? { userId: actor.id } : undefined);
      const existing = await tx.payment.findUnique({ where: { requestKey: input.requestKey },
        select: { id: true, studentPlanId: true, amountPaise: true, method: true, providerReference: true, paidAt: true, status: true } });
      if (existing) {
        if (existing.studentPlanId !== planId || existing.amountPaise !== input.amountPaise || existing.method !== input.method ||
          +existing.paidAt !== +input.paidAt) throw conflict("The request key is already used.");
        let originalReference = existing.providerReference;
        if (existing.status === "REJECTED") {
          const rejection = await tx.auditLog.findFirst({ where: { action: "COMMERCIAL_PAYMENT_REJECTED", resourceType: "Payment", resourceId: existing.id },
            orderBy: { createdAt: "desc" }, select: { metadata: true } });
          const metadata = z.object({ providerReference: z.string().nullable() }).safeParse(rejection?.metadata);
          if (metadata.success) originalReference = metadata.data.providerReference;
        }
        if (originalReference !== providerReference) throw conflict("The request key is already used.");
        return { id: existing.id };
      }
      if (plan.enrolmentStatus === "CANCELLED" || (await balance(tx, planId)).outstanding <= 0) {
        throw conflict("This agreement has no balance eligible for payment.");
      }
      const payment = await tx.payment.create({ data: {
        studentPlanId: planId, amountPaise: input.amountPaise, paidAt: input.paidAt, method: input.method,
        providerReference, reference: randomUUID(), requestKey: input.requestKey, status: "PENDING", recordedBy: actor.id,
      }, select: { id: true } });
      await audit(tx, actor.id, self ? "COMMERCIAL_PAYMENT_CLAIMED" : "COMMERCIAL_PAYMENT_RECORDED", "Payment", payment.id);
      return payment;
    });
    res.status(201).json(row);
  };
  office.router.post("/enrolments/:id/payments", office.route(submitPayment(false)));
  student.router.post("/enrolments/:id/payments", student.route(submitPayment(true)));
  office.router.post("/payments/:id/:action", office.route(async (req, res, actor) => {
    const { id: paymentId, action } = z.object({ id, action: z.enum(["verify", "reject"]) }).parse(req.params);
    if (action === "verify") {
      z.object({ evidenceChecked: z.literal(true) }).strict().parse(req.body);
      await serial(tx => verifyPayment(tx, paymentId, actor.id));
    } else {
      const { reason } = z.object({ reason: title }).strict().parse(req.body);
      await serial(async tx => {
        const row = await tx.payment.findFirst({ where: { id: paymentId, studentPlan: commercial }, select: { status: true, providerReference: true } });
        if (!row) throw missing();
        if (row.status === "REJECTED") return;
        if (row.status !== "PENDING") throw conflict("Only pending submissions may be rejected.");
        await tx.payment.update({ where: { id: paymentId }, data: { status: "REJECTED", providerReference: null } });
        await tx.auditLog.create({ data: { actorId: actor.id, action: "COMMERCIAL_PAYMENT_REJECTED", resourceType: "Payment", resourceId: paymentId, metadata: { reason, providerReference: row.providerReference } } });
      });
    }
    res.sendStatus(204);
  }));
  office.router.post("/refunds", office.route(async (req, res, actor) => {
    if (actor.role !== "SUPER_ADMIN") throw new CommercialError(403, "Only a super administrator may record refunds.");
    const input = z.object({ requestKey: z.uuid(), paymentId: id, amountPaise: amount, reference: title, reason: description, sent: z.literal(true) }).strict().parse(req.body);
    const row = await serial(async tx => {
      const previous = await tx.planRefund.findUnique({ where: { requestKey: input.requestKey } });
      if (previous) {
        if (previous.paymentId !== input.paymentId || previous.amountPaise !== input.amountPaise || previous.reference !== input.reference) throw conflict("The request key is already used.");
        return { id: previous.id };
      }
      const payment = await tx.payment.findFirst({ where: { id: input.paymentId, ...verified, studentPlan: commercial },
        select: { id: true, amountPaise: true, studentPlan: { select: { studentId: true } }, refunds: { select: { amountPaise: true } },
          allocations: { select: { instalmentId: true, amountPaise: true, instalment: { select: { position: true } } } } } });
      if (!payment) throw missing();
      if (input.amountPaise > payment.amountPaise - payment.refunds.reduce((sum, item) => sum + item.amountPaise, 0)) throw conflict("The refund exceeds this payment’s refundable balance.");
      const byInstalment = new Map<string, { id: string; position: number; outstanding: number }>();
      for (const allocation of payment.allocations) {
        const item = byInstalment.get(allocation.instalmentId) ?? { id: allocation.instalmentId, position: allocation.instalment.position, outstanding: 0 };
        item.outstanding += allocation.amountPaise;
        byInstalment.set(item.id, item);
      }
      const parts = allocationsFor(input.amountPaise, [...byInstalment.values()].sort((a, b) => b.position - a.position));
      const refund = await tx.planRefund.create({ data: {
        paymentId: input.paymentId, amountPaise: input.amountPaise, reference: input.reference, reason: input.reason, requestKey: input.requestKey, actorId: actor.id,
      }, select: { id: true } });
      await tx.paymentAllocation.createMany({ data: parts.map(part => ({ ...part, amountPaise: -part.amountPaise, paymentId: payment.id, refundId: refund.id })) });
      await tx.studentNotification.create({ data: { studentId: payment.studentPlan.studentId, kind: "COMMERCIAL_REFUND_RECORDED" } });
      await audit(tx, actor.id, "COMMERCIAL_REFUND_RECORDED", "PlanRefund", refund.id);
      return refund;
    });
    res.status(201).json(row);
  }));
  const receipt = (self: boolean) => async (req: Request, res: Response, actor: Actor) => {
    const payment = await db.payment.findFirst({ where: { id: id.parse(req.params.id), ...verified, receiptNumber: { not: null },
      studentPlan: { ...commercial, student: self ? { userId: actor.id } : undefined } },
      select: { method: true, paidAt: true, amountPaise: true, receiptNumber: true, verifiedAt: true, studentPlan: { select: { id: true, agreement: true } } } });
    if (!payment) throw missing();
    const agreement = agreementSchema.parse(payment.studentPlan.agreement);
    res.json({ number: payment.receiptNumber?.toString(), issuedAt: payment.verifiedAt, paidAt: payment.paidAt, method: payment.method,
      amountPaise: payment.amountPaise, currency: "INR", agreementId: payment.studentPlan.id, studentName: agreement.studentName, packageName: agreement.package.name });
  };
  office.router.get("/receipts/:id", office.route(receipt(false)));
  student.router.get("/receipts/:id", student.route(receipt(true)));

  office.router.patch("/instalments/:id", office.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const { dueAt, reason } = z.object({ dueAt: date, reason: title }).strict().parse(req.body);
    if (dueAt <= new Date()) throw invalid("Choose a future due date.");
    await serial(async tx => {
      const item = await tx.planInstalment.findFirst({ where: { id: key, studentPlan: commercial }, select: { dueAt: true, allocations: { select: { id: true }, take: 1 }, credits: { select: { creditId: true }, take: 1 }, studentPlan: { select: { enrolmentStatus: true } } } });
      if (!item) throw missing();
      if (item.allocations.length || item.credits.length || ["CANCELLED", "COMPLETED"].includes(item.studentPlan.enrolmentStatus)) throw conflict("Only unallocated instalments on open agreements can be rescheduled.");
      await tx.planInstalment.update({ where: { id: key }, data: { dueAt } });
      await tx.auditLog.create({ data: { actorId: actor.id, action: "COMMERCIAL_INSTALMENT_RESCHEDULED", resourceType: "PlanInstalment", resourceId: key,
        metadata: { previousDue: item.dueAt.toISOString(), newDue: dueAt.toISOString(), reason } } });
    });
    res.sendStatus(204);
  }));
  office.router.post("/enrolments/:id/amendments", office.route(async (req, res, actor) => {
    const planId = id.parse(req.params.id);
    const input = z.object({ requestKey: z.uuid(), description, extraSessions: z.number().int().min(0).max(10000).default(0),
      newExpiry: date.optional(), addedPaise: money.default(0), dueAt: date.optional() }).strict()
      .refine(item => !!(item.newExpiry || item.extraSessions || item.addedPaise) && (!item.addedPaise || !!item.dueAt)).parse(req.body);
    const row = await serial(async tx => {
      const previous = await tx.planAmendment.findUnique({ where: { requestKey: input.requestKey } });
      if (previous) {
        if (previous.studentPlanId !== planId) throw conflict("The request key is already used.");
        return { id: previous.id };
      }
      const plan = await getPlan(tx, planId);
      if (["COMPLETED", "CANCELLED"].includes(plan.enrolmentStatus)) throw conflict("This agreement is closed.");
      if (input.newExpiry && (input.newExpiry <= new Date() || plan.validityEndsAt && input.newExpiry <= plan.validityEndsAt)) throw invalid("An extension must increase validity.");
      if (input.addedPaise && (await balance(tx, planId)).contracted + input.addedPaise > 1_000_000_000) throw invalid("The amended agreement exceeds the supported amount.");
      const { dueAt, ...data } = input;
      const amendment = await tx.planAmendment.create({ data: { ...data, studentPlanId: planId, actorId: actor.id, previousExpiry: plan.validityEndsAt }, select: { id: true } });
      if (input.newExpiry) await tx.studentPlan.update({ where: { id: planId }, data: { validityEndsAt: input.newExpiry } });
      if (input.addedPaise && dueAt) {
        const position = (await tx.planInstalment.aggregate({ where: { studentPlanId: planId }, _max: { position: true } }))._max.position ?? -1;
        await tx.planInstalment.create({ data: { studentPlanId: planId, position: position + 1, amountPaise: input.addedPaise, dueAt } });
      }
      await tx.studentNotification.create({ data: { studentId: plan.studentId, kind: "COMMERCIAL_PLAN_UPDATED" } });
      await audit(tx, actor.id, "COMMERCIAL_AGREEMENT_AMENDED", "PlanAmendment", amendment.id);
      return amendment;
    });
    res.status(201).json(row);
  }));
  office.router.post("/enrolments/:id/credits", office.route(async (req, res, actor) => {
    if (actor.role !== "SUPER_ADMIN") throw new CommercialError(403, "Only a super administrator may approve credits and write-offs.");
    const planId = id.parse(req.params.id);
    const input = z.object({ requestKey: z.uuid(), kind: z.enum(["CREDIT", "WRITE_OFF"]), amountPaise: amount, reason: description }).strict().parse(req.body);
    const row = await serial(async tx => {
      const previous = await tx.planCredit.findUnique({ where: { requestKey: input.requestKey } });
      if (previous) {
        if (previous.studentPlanId !== planId || previous.kind !== input.kind || previous.amountPaise !== input.amountPaise) throw conflict("The request key is already used.");
        return { id: previous.id };
      }
      const plan = await getPlan(tx, planId);
      const current = await balance(tx, planId);
      const parts = allocationsFor(input.amountPaise, current.instalments);
      const credit = await tx.planCredit.create({ data: { ...input, studentPlanId: planId, actorId: actor.id,
        allocations: { create: parts } }, select: { id: true } });
      await audit(tx, actor.id, "COMMERCIAL_" + input.kind, "PlanCredit", credit.id);
      await tx.studentNotification.create({ data: { studentId: plan.studentId, kind: "COMMERCIAL_PLAN_UPDATED" } });
      return credit;
    });
    res.status(201).json(row);
  }));
  const addUsage = (counsellor: boolean) => async (req: Request, res: Response, actor: Actor) => {
    const planId = id.parse(req.params.id);
    const { requestKey, quantity, benefitKey } = z.object({ requestKey: z.uuid(), quantity: z.number().int().min(1).max(10000), benefitKey: slug }).strict().parse(req.body);
    const row = await serial(async tx => {
      const plan = await getPlan(tx, planId, counsellor ? activeAssignment(actor.id) : undefined);
      const previous = await tx.planUsage.findUnique({ where: { requestKey }, select: { id: true, studentPlanId: true, benefitKey: true, quantity: true } });
      if (previous) {
        if (previous.studentPlanId !== planId || previous.benefitKey !== benefitKey || previous.quantity !== quantity) throw conflict("The request key is already used.");
        return { id: previous.id };
      }
      await checkService(tx, { studentPlanId: planId, studentId: plan.studentId, startsAt: new Date(), benefitKey, quantity });
      const usage = await tx.planUsage.create({ data: { studentPlanId: planId, requestKey, benefitKey, quantity, actorId: actor.id }, select: { id: true } });
      await audit(tx, actor.id, "COMMERCIAL_SERVICE_USED", "PlanUsage", usage.id);
      return usage;
    });
    res.status(201).json(row);
  };
  office.router.post("/enrolments/:id/usage", office.route(addUsage(false)));
  staff.router.post("/enrolments/:id/usage", staff.route(addUsage(true)));
  office.router.post("/usage/:id/reverse", office.route(async (req, res, actor) => {
    const key = id.parse(req.params.id);
    const { reason } = z.object({ reason: title }).strict().parse(req.body);
    await serial(async tx => {
      const item = await tx.planUsage.findUnique({ where: { id: key }, select: { reversedAt: true, meeting: { select: { status: true } } } });
      if (!item) throw missing();
      if (item.reversedAt) return;
      if (item.meeting?.status === "SCHEDULED") throw conflict("Cancel the appointment before reversing reserved usage.");
      await tx.planUsage.update({ where: { id: key }, data: { reversedAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: actor.id, action: "COMMERCIAL_USAGE_REVERSED", resourceType: "PlanUsage", resourceId: key, metadata: { reason } } });
    });
    res.sendStatus(204);
  }));
  const ask = (counsellor: boolean) => async (req: Request, res: Response, actor: Actor) => {
    const key = id.parse(req.params.id);
    const { message } = z.object({ message: description }).strict().parse(req.body);
    const row = await serial(async tx => {
      const plan = await getPlan(tx, key, counsellor ? activeAssignment(actor.id) : { userId: actor.id });
      const user = await tx.studentProfile.findUniqueOrThrow({ where: { id: plan.studentId },
        select: { phone: true, user: { select: { email: true, mobile: true, name: true } } } });
      return tx.lead.create({ data: { name: user.user.name, email: user.user.email, phone: user.phone ?? user.user.mobile ?? "",
        convertedStudentId: plan.studentId, source: "PACKAGE_SUPPORT", message: `Agreement ${plan.id}\n${message}` }, select: { id: true } });
    });
    res.status(201).json(row);
  };
  student.router.post("/enrolments/:id/support", student.route(ask(false)));
  staff.router.post("/enrolments/:id/support", staff.route(ask(true)));
  office.router.get("/report", office.route(async (req, res) => {
    const { from, until } = serialRange.parse(req.query);
    const packageId = id.optional().parse(req.query.packageId);
    const scope = { ...commercial, planId: packageId };
    const qualified = { ...verified, studentPlan: scope };
    const grouped = db.payment.groupBy({ by: ["method"], orderBy: { method: "asc" },
      where: { ...qualified, paidAt: { gte: from, lt: until } }, _sum: { amountPaise: true }, _count: { _all: true } });
    const [paid, reversed, obligations, allocations, credits] = await db.$transaction([
      grouped,
      db.planRefund.aggregate({ where: { payment: qualified, createdAt: { gte: from, lt: until } }, _sum: { amountPaise: true } }),
      db.planInstalment.aggregate({ where: { studentPlan: scope }, _sum: { amountPaise: true } }),
      db.paymentAllocation.aggregate({ where: { instalment: { studentPlan: scope } }, _sum: { amountPaise: true } }),
      db.planCredit.aggregate({ where: { studentPlan: scope }, _sum: { amountPaise: true } }),
    ]);
    const methods = paid.map(item => ({ method: item.method, gross: item._sum.amountPaise ?? 0, count: item._count._all }));
    const gross = methods.reduce((sum, item) => sum + item.gross, 0);
    const refunds = reversed._sum.amountPaise ?? 0;
    res.json({ from, until, methods, gross, refunds, net: gross - refunds,
      outstanding: (obligations._sum.amountPaise ?? 0) - (allocations._sum.amountPaise ?? 0) - (credits._sum.amountPaise ?? 0) });
  }));
}
