import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import { mail } from "../../portal-auth.js";

const prefix = "megas-crm-invite:";
const digest = (code: string) => createHash("sha256").update(code).digest("hex");
const eligibleStages = ["COUNSELLING", "QUALIFIED", "CONVERTED"];

export async function issueInvitation(db: PrismaClient, leadId: string, actorId: string) {
  const code = randomBytes(24).toString("base64url");
  const invitationId = prefix + leadId;
  const recipient = await db.$transaction(async tx => {
    const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { email: true, status: true, convertedStudentId: true } });
    if (!lead?.email || lead.convertedStudentId || !eligibleStages.includes(lead.status)) return null;
    const email = lead.email.trim().toLowerCase();
    const data = { identifier: prefix + digest(code), value: email, expiresAt: new Date(Date.now() + 24 * 3600000) };
    await tx.verification.upsert({ where: { id: invitationId }, create: { id: invitationId, ...data }, update: data });
    await tx.auditLog.create({ data: { actorId, action: "CRM_INVITATION_ISSUED", resourceType: "Lead", resourceId: leadId } });
    return email;
  }, { isolationLevel: "Serializable" });
  if (!recipient) return false;
  try {
    await mail(recipient, "Link your MEGA'S Education enquiry", [
      "Sign in with this verified email address, open Account settings in the student portal and enter the following invitation code within 24 hours:",
      code,
      "If you weren’t expecting this invitation, you can ignore it.",
    ].join("\n\n"));
  } catch {
    await db.verification.deleteMany({ where: { id: invitationId, identifier: prefix + digest(code) } });
    return false;
  }
  return true;
}

export async function acceptInvitation(tx: Prisma.TransactionClient, code: string, user: { id: string; email: string; name: string }) {
  const invite = await tx.verification.findFirst({
    where: { identifier: prefix + digest(code), value: user.email.toLowerCase(), expiresAt: { gt: new Date() } },
  });
  if (!invite?.id.startsWith(prefix)) return false;
  const leadId = invite.id.slice(prefix.length);
  const lead = await tx.lead.findUnique({ where: { id: leadId }, select: { email: true, status: true, convertedStudentId: true } });
  if (lead?.email?.trim().toLowerCase() !== invite.value || !eligibleStages.includes(lead.status)) return false;
  const profile = await tx.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (lead.convertedStudentId) return lead.convertedStudentId === profile?.id;
  const student = profile ?? await tx.studentProfile.create({ data: { userId: user.id, firstName: user.name }, select: { id: true } });
  await tx.lead.update({ where: { id: leadId }, data: { convertedStudentId: student.id, status: "CONVERTED" } });
  await tx.auditLog.create({ data: { actorId: user.id, action: "CRM_INVITATION_ACCEPTED", resourceType: "Lead", resourceId: leadId } });
  return true;
}
