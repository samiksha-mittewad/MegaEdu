import { z } from "zod";

export const sections = ["executive", "crm", "admissions", "students", "counsellors", "finance", "engagement", "support", "quality"] as const;
export type Section = typeof sections[number];
export const timezone = "Asia/Kolkata";
const day = 86_400_000;

export const filters = z.strictObject({
  section: z.enum(sections).default("executive"),
  from: z.iso.date(),
  to: z.iso.date(),
  cycle: z.coerce.number().int().min(2000).max(2100).optional(),
}).refine(({ from, to }) => {
  const days = (Date.parse(to) - Date.parse(from)) / day + 1;
  return days >= 1 && days <= 366;
}, { message: "Choose a date range of 1 to 366 days." });

export function reportingPeriods(from: string, to: string) {
  const start = Date.parse(from + "T00:00:00+05:30");
  const end = Date.parse(to + "T00:00:00+05:30") + day;
  return {
    current: { gte: new Date(start), lt: new Date(end) },
    previous: { gte: new Date(start - (end - start)), lt: new Date(start) },
  };
}
export type Range = ReturnType<typeof reportingPeriods>["current"];
