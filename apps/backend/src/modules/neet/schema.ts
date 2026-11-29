import { z } from "zod";

const id = z.string().regex(/^[a-z0-9-]{1,100}$/);
const label = z.string().trim().min(1).max(160);
const rank = z.number().int().min(1).max(2147483647);
export const authority = z.enum(["MCC", "Maharashtra CET Cell"]);
export const course = z.enum(["MBBS", "BDS"]);
export const round = z.enum(["Round 1", "Round 2", "Round 3", "Mop-up", "Stray vacancy", "Special stray vacancy", "Additional round"]);
const ownership = z.enum(["Government", "Government-aided", "Private", "Deemed", "Central"]);
const quota = z.enum(["All India", "State", "Deemed", "Institutional", "Management", "Minority", "NRI", "Other"]);
const hash = z.string().regex(/^[a-f0-9]{64}$/);
const source = z.url().refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  const domains = ["mcc.nic.in", "cdn.s3waas.gov.in", "mahacet.org", "maharashtra.gov.in", "dhse.maharashtra.gov.in", "caprounds.com"];
  return url.protocol === "https:" && !url.username && !url.password && !url.port && domains.some(host => url.hostname === host || url.hostname.endsWith("." + host));
}, "Expected an official HTTPS publication URL.");

const collegeSchema = z.object({ id, name: label, city: label, state: label, ownership }).strict();
const optionSchema = z.object({
  id, collegeId: id, authority, course, quota, category: label, round,
}).strict();
const cutoffSchema = z.object({
  optionId: id, year: z.number().int().min(2022).max(2026), rankType: z.enum(["AIR", "State merit rank"]),
  openingRank: rank, closingRank: rank, sourceUrl: source, sourceSha256: hash,
}).strict();

export const datasetSchema = z.object({
  version: id, colleges: z.array(collegeSchema).min(1).max(3000),
  options: z.array(optionSchema).min(1).max(30000), cutoffs: z.array(cutoffSchema).min(1).max(150000),
}).strict().superRefine((data, context) => {
  const issue = (message: string) => context.addIssue({ code: "custom", message });
  const collegeIds = new Set(data.colleges.map(row => row.id));
  const optionIds = new Set(data.options.map(row => row.id));
  if (collegeIds.size !== data.colleges.length || optionIds.size !== data.options.length) issue("Duplicate college or option ID");
  const optionKeys = new Set<string>();
  for (const option of data.options) {
    const key = JSON.stringify([option.collegeId, option.authority, option.course, option.quota, option.category.toLowerCase(), option.round]);
    if (!collegeIds.has(option.collegeId) || optionKeys.has(key)) issue(`Unresolved or duplicate seat cohort: ${option.id}`);
    if ((option.quota === "All India" && option.authority !== "MCC") || (option.quota === "State" && option.authority === "MCC")) issue(`Quota does not match authority: ${option.id}`);
    optionKeys.add(key);
  }
  if (new Set(data.options.map(option => option.collegeId)).size !== collegeIds.size) issue("Every college needs a documented seat cohort");
  const cutoffKeys = new Set<string>();
  const represented = new Set<string>();
  for (const row of data.cutoffs) {
    const key = JSON.stringify([row.optionId, row.year, row.rankType]);
    if (!optionIds.has(row.optionId) || row.openingRank > row.closingRank || cutoffKeys.has(key)) issue(`Invalid or duplicate cutoff: ${row.optionId} / ${row.year} / ${row.rankType}`);
    cutoffKeys.add(key);
    represented.add(row.optionId);
  }
  if ([...optionIds].some(optionId => !represented.has(optionId))) issue("Every seat cohort needs at least one source record");
});

export const predictionSchema = z.object({
  year: z.number().int().min(2022).max(2027),
  rank, rankType: z.enum(["AIR", "State merit rank"]),
  authority, course,
  quota: quota.optional(), round: round.optional(), category: label.optional(),
  states: z.array(label).max(40).default([]), ownership: z.array(ownership).max(5).default([]),
  budgetPaise: z.number().int().nonnegative().optional(), location: z.string().trim().max(100).optional(),
}).strict();

export type Dataset = z.infer<typeof datasetSchema>;
export type Cutoff = z.infer<typeof cutoffSchema>;
export type PredictionInput = z.infer<typeof predictionSchema>;
