import type { Prisma } from "@prisma/client";
import { settlement, verified } from "../commercial/ledger.js";
import type { Range, Section } from "./period.js";

type Unit = "count" | "paise" | "percent";
type Query = (db: Prisma.TransactionClient, range: Range, cycle?: number) => Promise<number | null>;
type Metric = { key: string; label: string; definition: string; unit: Unit; sections: Section[]; query: Query; usesCycle: boolean; snapshot: boolean };
const registry: Metric[] = [];
function define(key: string, label: string, definition: string, sections: Section[], query: Query, options: { unit?: Unit; usesCycle?: boolean; snapshot?: boolean } = {}) {
  registry.push({ key, label, definition, sections, query, unit: options.unit ?? "count", usesCycle: options.usesCycle ?? false, snapshot: options.snapshot ?? false });
}

define("leads", "New enquiries", "Lead records created during the period.", ["executive", "crm"], (db, range) =>
  db.lead.count({ where: { createdAt: range } }));
define("linkedLeads", "Enquiries linked to students", "Leads created during the period with a current student conversion link.", ["crm"], (db, range) =>
  db.lead.count({ where: { createdAt: range, convertedStudentId: { not: null } } }));
define("leadConversion", "Enquiry cohort conversion", "Share of enquiries created in the period that currently have a student conversion link. A prior cohort has had longer to convert.", ["crm"], async (db, range) => {
  const total = await db.lead.count({ where: { createdAt: range } });
  if (!total) return null;
  const linked = await db.lead.count({ where: { createdAt: range, convertedStudentId: { not: null } } });
  return 100 * linked / total;
}, { unit: "percent" });
define("unassignedLeads", "Unassigned open enquiries", "Current enquiries without an owner, excluding converted and lost enquiries.", ["crm", "quality"], db =>
  db.lead.count({ where: { ownerId: null, status: { notIn: ["CONVERTED", "LOST"] } } }), { snapshot: true });
define("unsourcedLeads", "Enquiries with no source", "Enquiries created in the period with no recorded source.", ["quality", "crm"], (db, range) =>
  db.lead.count({ where: { createdAt: range, OR: [{ source: null }, { source: "" }] } }));
define("websiteEnquiries", "Website enquiries", "Enquiries created in the period with a recorded website entry point.", ["crm"], (db, range) =>
  db.lead.count({ where: { createdAt: range, websiteEntryPoint: { not: null } } }));
define("applications", "New applications", "CRM application records created in the period, optionally filtered by admission cycle.", ["admissions"], (db, range, cycle) =>
  db.crmApplication.count({ where: { createdAt: range, cycle } }), { usesCycle: true });
define("confirmed", "Currently confirmed applications", "Applications still confirmed with a recorded confirmation date in the selected period. Reopened applications are excluded.", ["executive", "admissions"], (db, range, cycle) =>
  db.crmApplication.count({ where: { status: "CONFIRMED", confirmedAt: range, cycle } }), { usesCycle: true });
define("confirmedStudents", "Students with confirmed applications", "Distinct students with a currently confirmed application and a recorded confirmation date in the period.", ["admissions"], async (db, range, cycle) =>
  db.studentProfile.count({ where: { applications: { some: { status: "CONFIRMED", confirmedAt: range, cycle } } } }), { usesCycle: true });
define("undatedConfirmations", "Confirmations missing a date", "Current confirmed applications with no recorded confirmation timestamp.", ["quality", "admissions"], (db, _range, cycle) =>
  db.crmApplication.count({ where: { status: "CONFIRMED", confirmedAt: null, cycle } }), { usesCycle: true, snapshot: true });
define("newStudents", "New student profiles", "Student profiles created in the period.", ["executive", "students"], (db, range) =>
  db.studentProfile.count({ where: { createdAt: range } }));
define("onboarded", "Completed onboarding", "Profiles with an onboarding completion timestamp in the period.", ["students"], (db, range) =>
  db.studentProfile.count({ where: { onboardingCompletedAt: range } }));
define("documentRequests", "Document requirements issued", "Student-specific requirements created in the period.", ["students"], (db, range) =>
  db.studentDocumentRequirement.count({ where: { createdAt: range } }));
define("uploaded", "Document uploads", "Document records created during the period, including replacements.", ["students"], (db, range) =>
  db.studentDocument.count({ where: { createdAt: range } }));
define("reviewQueue", "Documents awaiting review", "Current uploaded or under-review documents with no replacement.", ["students", "quality"], db =>
  db.studentDocument.count({ where: { status: { in: ["UPLOADED", "UNDER_REVIEW"] }, replacement: null } }), { snapshot: true });
define("incompleteChecklists", "Students with incomplete checklists", "Students with an active requirement lacking a current verified document.", ["students", "quality"], db =>
  db.studentProfile.count({ where: { documentRequirements: { some: { withdrawnAt: null, documents: { none: { status: "VERIFIED", replacement: null } } } } } }), { snapshot: true });
define("assignedStudents", "Students with active assignments", "Distinct students with at least one open counsellor assignment.", ["counsellors"], db =>
  db.studentProfile.count({ where: { assignments: { some: { endedAt: null } } } }), { snapshot: true });
define("followUpsCompleted", "Follow-ups completed", "CRM tasks with a completion timestamp in the period.", ["crm", "counsellors"], (db, range) =>
  db.crmTask.count({ where: { completedAt: range } }));
define("followUpsOverdue", "Overdue follow-ups", "Current incomplete CRM tasks whose recorded deadline has passed.", ["counsellors", "quality"], db =>
  db.crmTask.count({ where: { completedAt: null, dueAt: { lt: new Date() } } }), { snapshot: true });
for (const [status, key, label] of [["COMPLETED", "completed", "Completed appointments"], ["NO_SHOW", "noShows", "Appointment no-shows"], ["CANCELLED", "cancelled", "Cancelled appointments"], ["SCHEDULED", "scheduled", "Scheduled appointments"]] as const) {
  define(key, label, "Current meeting status for appointments starting in the period.", key === "completed" ? ["executive", "counsellors"] : ["counsellors"], (db, range) =>
    db.meeting.count({ where: { startsAt: range, status } }));
}
define("consumed", "Entitlement units consumed", "Non-reversed usage entries created in the period, directly recorded or linked to a completed meeting.", ["counsellors"], async (db, range) =>
  (await db.planUsage.aggregate({ where: { createdAt: range, reversedAt: null, OR: [{ meetingId: null }, { meeting: { status: "COMPLETED" } }] }, _sum: { quantity: true } }))._sum.quantity ?? 0);
define("bookmarks", "Resource bookmarks", "Retained bookmark records created in the period.", ["engagement"], (db, range) =>
  db.resourceBookmark.count({ where: { createdAt: range } }));
define("resources", "Approved resources", "Resources with a recorded approval timestamp in the period.", ["engagement"], (db, range) =>
  db.studentResource.count({ where: { approvedAt: range } }));
define("posts", "Approved community posts", "Currently approved posts with a recorded publication timestamp in the period.", ["engagement"], (db, range) =>
  db.communityPost.count({ where: { publishedAt: range, moderationState: "APPROVED" } }));
define("registrations", "Active event registrations", "Currently uncancelled registrations created in the period. Registrations measure sign-up, not attendance.", ["engagement"], (db, range) =>
  db.eventRegistration.count({ where: { createdAt: range, cancelledAt: null } }));
define("tickets", "Support tickets opened", "Support tickets created in the period.", ["support"], (db, range) =>
  db.helpTicket.count({ where: { createdAt: range } }));
define("resolved", "Support tickets resolved", "Support tickets with a resolution timestamp in the period.", ["support"], (db, range) =>
  db.helpTicket.count({ where: { resolvedAt: range } }));

const versioned = { packageVersionId: { not: null } } as const;
const commercialPayment = { ...verified, studentPlan: versioned } as const;
async function contractedFees(db: Prisma.TransactionClient) {
  const base = await db.studentPlan.aggregate({ where: versioned, _sum: { agreedFeePaise: true } });
  const amendments = await db.planAmendment.aggregate({ where: { studentPlan: versioned }, _sum: { addedPaise: true } });
  return (base._sum.agreedFeePaise ?? 0) + (amendments._sum.addedPaise ?? 0);
}
async function collections(db: Prisma.TransactionClient, range: Range) {
  return (await db.payment.aggregate({ where: { ...commercialPayment, paidAt: range }, _sum: { amountPaise: true } }))._sum.amountPaise ?? 0;
}
async function refunds(db: Prisma.TransactionClient, range: Range) {
  return (await db.planRefund.aggregate({ where: { payment: commercialPayment, createdAt: range }, _sum: { amountPaise: true } }))._sum.amountPaise ?? 0;
}
define("gross", "Gross confirmed collections", "Verified commercial payments grouped by recorded payment date. Pending claims and legacy unversioned plans are excluded.", ["finance"], collections, { unit: "paise" });
define("refunds", "Refunds recorded", "Commercial refund amounts grouped by refund creation date.", ["finance"], refunds, { unit: "paise" });
define("net", "Net collections", "Gross confirmed collections minus refunds recorded in the period. This is a cash metric.", ["finance"], async (db, range) =>
  await collections(db, range) - await refunds(db, range), { unit: "paise" });
define("pending", "Pending payment records", "Current pending payments on versioned agreements.", ["finance"], db =>
  db.payment.count({ where: { status: "PENDING", studentPlan: { packageVersionId: { not: null } } } }), { snapshot: true });
define("legacy", "Legacy payment records excluded", "Payments linked to unversioned agreements, excluded from Phase 8 ledger analytics.", ["finance"], db =>
  db.payment.count({ where: { studentPlan: { packageVersionId: null } } }), { snapshot: true });

define("contracted", "Total contracted fees", "All versioned agreements, including fee amendments and closed agreements with ledger history.", ["finance"], contractedFees, { unit: "paise", snapshot: true });
define("outstanding", "Net outstanding fees", "All-time contracted fees less credits, write-offs and net confirmed collections. Overpayments can offset outstanding fees in this portfolio total.", ["finance"], async db => {
  const contracted = await contractedFees(db);
  const credits = await db.planCredit.groupBy({ by: ["kind"], where: { studentPlan: versioned }, _sum: { amountPaise: true } });
  const gross = await db.payment.aggregate({ where: commercialPayment, _sum: { amountPaise: true } });
  const refunded = await db.planRefund.aggregate({ where: { payment: commercialPayment }, _sum: { amountPaise: true } });
  return settlement(contracted, credits.find(row => row.kind === "CREDIT")?._sum.amountPaise ?? 0,
    credits.find(row => row.kind === "WRITE_OFF")?._sum.amountPaise ?? 0, gross._sum.amountPaise ?? 0, refunded._sum.amountPaise ?? 0).outstanding;
}, { unit: "paise", snapshot: true });

export const metrics = registry;

export async function readReport(db: Prisma.TransactionClient, section: Section, current: Range, previous: Range, cycle?: number) {
  const rows = [];
  for (const { key, label, definition, unit, snapshot, usesCycle, query } of metrics.filter(metric => metric.sections.includes(section))) {
    const value = await query(db, current, cycle);
    const prior = snapshot ? null : await query(db, previous, cycle);
    rows.push({ key, label, definition, unit, snapshot, usesCycle, value, prior, change: value === null || prior === null ? null : value - prior });
  }
  return rows;
}

export async function breakdown(db: Prisma.TransactionClient, section: Section, range: Range, cycle?: number) {
  if (section === "admissions") {
    const rows = await db.crmApplication.groupBy({ by: ["status"], where: { createdAt: range, cycle }, _count: { _all: true } });
    return { title: "Current status of applications created in the period", unit: "count" as const,
      rows: rows.map(row => ({ label: row.status, value: row._count._all })) };
  }
  if (section === "crm") {
    const stages = ["NEW", "CONTACTED", "COUNSELLING", "QUALIFIED", "CONVERTED", "LOST"];
    const rows = await db.lead.groupBy({ by: ["status"], where: { createdAt: range, status: { in: stages } }, _count: { _all: true } });
    return { title: "Current stage of enquiries created in the period", unit: "count" as const,
      rows: stages.map(label => ({ label, value: rows.find(row => row.status === label)?._count._all ?? 0 })) };
  }
  if (section === "finance") {
    const methods = ["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "OTHER"];
    const rows = await db.payment.groupBy({ by: ["method"], where: { ...commercialPayment, paidAt: range }, _sum: { amountPaise: true } });
    const known = methods.map(label => ({ label, value: rows.find(row => row.method === label)?._sum.amountPaise ?? 0 }));
    const unknown = rows.filter(row => !methods.includes(row.method)).reduce((sum, row) => sum + (row._sum.amountPaise ?? 0), 0);
    return { title: "Gross collections by payment method", unit: "paise" as const,
      rows: unknown ? [...known, { label: "UNCLASSIFIED", value: unknown }] : known };
  }
  return null;
}
