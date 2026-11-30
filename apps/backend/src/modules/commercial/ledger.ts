import type { Prisma } from "@prisma/client";
import { agreementSchema, allocationsFor, conflict, missing } from "./rules.js";

export const verified = { status: "CONFIRMED", verifiedAt: { not: null } } as const;
export const audit = (tx: Prisma.TransactionClient, actorId: string, action: string, resourceType: string, resourceId: string) =>
  tx.auditLog.create({ data: { actorId, action, resourceType, resourceId } });

export function settlement(contracted: number, credits: number, writeOffs: number, gross: number, refunds: number) {
  const due = contracted - credits - writeOffs;
  const net = gross - refunds;
  return { due, net, outstanding: due - net };
}

export async function balance(tx: Prisma.TransactionClient, studentPlanId: string) {
  const [plan, instalments, collected, refunded, adjustments] = await Promise.all([
    tx.studentPlan.findFirst({ where: { id: studentPlanId, packageVersionId: { not: null } },
      select: { agreedFeePaise: true, enrolmentStatus: true, startsAt: true, validityEndsAt: true, agreement: true,
        amendments: { select: { addedPaise: true, extraSessions: true } } } }),
    tx.planInstalment.findMany({ where: { studentPlanId }, orderBy: [{ dueAt: "asc" }, { position: "asc" }],
      include: { allocations: { select: { amountPaise: true } }, credits: { select: { amountPaise: true } } } }),
    tx.payment.aggregate({ where: { studentPlanId, ...verified }, _sum: { amountPaise: true } }),
    tx.planRefund.aggregate({ where: { payment: { studentPlanId, ...verified } }, _sum: { amountPaise: true } }),
    tx.planCredit.groupBy({ by: ["kind"], orderBy: { kind: "asc" }, where: { studentPlanId }, _sum: { amountPaise: true } }),
  ]);
  if (!plan) throw missing();
  const contracted = plan.agreedFeePaise + plan.amendments.reduce((sum, item) => sum + item.addedPaise, 0);
  const gross = collected._sum.amountPaise ?? 0;
  const refunds = refunded._sum.amountPaise ?? 0;
  const credits = adjustments.find(item => item.kind === "CREDIT")?._sum.amountPaise ?? 0;
  const writeOffs = adjustments.find(item => item.kind === "WRITE_OFF")?._sum.amountPaise ?? 0;
  return { plan, contracted, credits, writeOffs, gross, refunds, ...settlement(contracted, credits, writeOffs, gross, refunds),
    instalments: instalments.map(({ allocations, credits: appliedCredits, ...item }) => ({ ...item,
      outstanding: item.amountPaise - [...allocations, ...appliedCredits].reduce((sum, part) => sum + part.amountPaise, 0) })) };
}

export async function verifyPayment(tx: Prisma.TransactionClient, paymentId: string, actorId: string) {
  const payment = await tx.payment.findFirst({ where: { id: paymentId, studentPlan: { packageVersionId: { not: null } } },
    select: { id: true, status: true, studentPlanId: true, amountPaise: true, method: true, recordedBy: true, verifiedAt: true } });
  if (!payment) throw missing();
  if (payment.status === "CONFIRMED" && payment.verifiedAt) return;
  if (payment.status !== "PENDING") throw conflict("Only pending payments may be verified.");
  const dualControl = process.env.FINANCE_DUAL_CONTROL === "true" || process.env.FINANCE_DUAL_CONTROL_METHODS?.split(",").map(method => method.trim()).includes(payment.method);
  if (dualControl && actorId === payment.recordedBy) throw conflict("A different administrator must verify this payment.");
  const ledger = await balance(tx, payment.studentPlanId);
  if (ledger.plan.enrolmentStatus === "CANCELLED") throw conflict("This agreement is closed to further collections.");
  const allocation = allocationsFor(payment.amountPaise, ledger.instalments);
  const [{ number }] = await tx.$queryRaw<{ number: bigint }[]>`SELECT nextval('"CommercialReceiptNumber"') AS number`;
  await tx.payment.update({ where: { id: payment.id }, data: { status: "CONFIRMED", verifiedAt: new Date(), verifiedBy: actorId, receiptNumber: number } });
  await tx.paymentAllocation.createMany({ data: allocation.map(item => ({ ...item, paymentId: payment.id })) });
  const plan = await tx.studentPlan.findUniqueOrThrow({ where: { id: payment.studentPlanId }, select: { studentId: true } });
  await tx.studentNotification.create({ data: { studentId: plan.studentId, kind: "COMMERCIAL_PAYMENT_CONFIRMED" } });
  await audit(tx, actorId, "COMMERCIAL_PAYMENT_CONFIRMED", "Payment", payment.id);
}

export async function serviceCapacity(tx: Prisma.TransactionClient, studentPlanId: string, key: string) {
  const ledger = await balance(tx, studentPlanId);
  const snapshot = agreementSchema.parse(ledger.plan.agreement);
  const service = key === "session" ? { quantity: snapshot.package.sessions } : snapshot.package.benefits.find(benefit => benefit.key === key);
  if (!service) throw missing();
  const capacity = service.quantity === null ? null : service.quantity + (key === "session" ? ledger.plan.amendments.reduce((sum, item) => sum + item.extraSessions, 0) : 0);
  const where = { studentPlanId, benefitKey: key, reversedAt: null };
  const [consumed, reserved] = await Promise.all([
    tx.planUsage.aggregate({ where: { ...where, OR: [{ meetingId: null }, { meeting: { status: "COMPLETED" } }] }, _sum: { quantity: true } }),
    tx.planUsage.aggregate({ where: { ...where, meeting: { status: "SCHEDULED" } }, _sum: { quantity: true } }),
  ]);
  return { capacity, consumed: consumed._sum.quantity ?? 0, reserved: reserved._sum.quantity ?? 0, ledger };
}

export async function checkService(tx: Prisma.TransactionClient, input: {
  studentPlanId: string; studentId: string; startsAt: Date; endsAt?: Date; benefitKey: string; quantity: number; existingReservation?: boolean;
}) {
  if (!await tx.studentPlan.findFirst({ where: { id: input.studentPlanId, studentId: input.studentId }, select: { id: true } })) throw missing();
  const { capacity, consumed, reserved, ledger } = await serviceCapacity(tx, input.studentPlanId, input.benefitKey);
  const { plan } = ledger;
  if (plan.enrolmentStatus !== "ACTIVE" || input.startsAt < plan.startsAt || (plan.validityEndsAt && (input.endsAt ?? input.startsAt) > plan.validityEndsAt)) throw conflict("The service is outside an active agreement’s validity.");
  const overdue = ledger.instalments.some(item => item.dueAt <= new Date() && item.outstanding > 0);
  if (overdue || (ledger.instalments.find(item => item.position === 0)?.outstanding ?? 0) > 0) throw conflict("The deposit and overdue instalments must be paid before using the package.");
  if (!input.existingReservation && capacity !== null && consumed + reserved + input.quantity > capacity) throw conflict("No entitlement remains for this service.");
}
