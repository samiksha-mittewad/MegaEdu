import { z } from "zod";
import { authorities, authorityQuotas, courses, ownerships, quotas, rounds, type Cutoff, type SeatOption } from "./model";

const id = z.string().regex(/^[a-z0-9-]+$/);
const rank = z.number().int().positive();
const source = z.url().refine(value => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && [
    "mcc.nic.in", "cdn.s3waas.gov.in", "mahacet.org", "maharashtra.gov.in", "caprounds.com",
  ].some(host => url.hostname === host || url.hostname.endsWith("." + host));
}, "Use an HTTPS link to the official allotment publication.");

export const officialCatalogueSchema = z.object({
  version: z.string().trim().min(1),
  colleges: z.array(z.object({
    id, name: z.string().trim().min(1), city: z.string().trim().min(1), state: z.string().trim().min(1), ownership: z.enum(ownerships),
  })),
  options: z.array(z.object({
    id, collegeId: id, course: z.enum(courses), authority: z.enum(authorities), quota: z.enum(quotas),
    category: z.string().trim().min(1), round: z.enum(rounds),
    tuitionPaise: z.number().int().nonnegative().nullable(), intake: rank.nullable(), duration: z.string().trim().min(1).nullable(),
  })),
  cutoffs: z.array(z.object({
    id, optionId: id, year: z.number().int().min(2022).max(2026),
    rankType: z.enum(["AIR", "State merit rank"]), open: rank, close: rank,
    source, verified: z.literal(true),
  })),
}).superRefine((data, ctx) => {
  function issue(message: string) { ctx.addIssue({ code: "custom", message }); }
  for (const rows of [data.colleges, data.options, data.cutoffs]) {
    if (new Set(rows.map(row => row.id)).size !== rows.length) issue("Duplicate record ID.");
  }
  const colleges = new Set(data.colleges.map(college => college.id));
  const options = new Map(data.options.map(option => [option.id, option]));
  const cohorts = new Set<string>();
  const identities = new Set<string>();
  for (const option of data.options) {
    const key = JSON.stringify([option.collegeId, option.course, option.authority, option.quota, option.category.toLowerCase(), option.round]);
    if (identities.has(key)) issue(`Duplicate seat cohort: ${option.id}`);
    identities.add(key);
    if (!colleges.has(option.collegeId) || !authorityQuotas[option.authority].includes(option.quota)) issue(`Invalid college or quota: ${option.id}`);
  }
  for (const record of data.cutoffs) {
    const key = `${record.optionId}:${record.year}:${record.rankType}`;
    if (!options.has(record.optionId) || record.open > record.close || cohorts.has(key)) issue(`Invalid or duplicate closing rank: ${record.id}`);
    cohorts.add(key);
  }
});

export type HistoricalMatch = {
  classification: SeatOption["classification"];
  referenceClosingAir: number | null;
  records: Cutoff[];
  explanation?: string;
};

export function matchHistoricalAir(records: Cutoff[], optionId: string, air: number, targetYear: number): HistoricalMatch {
  // Outcome data from the target cycle must not be used to backtest or predict that cycle.
  const comparable = records
    .filter(row => row.verified && row.optionId === optionId && row.rankType === "AIR" && row.year < targetYear)
    .sort((a, b) => b.year - a.year);
  if (!comparable.length) return { classification: "Insufficient Data", referenceClosingAir: null, records: [] };
  const closings = comparable.map(row => row.close).sort((a, b) => a - b);
  const middle = Math.floor(closings.length / 2);
  const referenceClosingAir = closings.length % 2 ? closings[middle] : Math.round(closings[middle - 1] + (closings[middle] - closings[middle - 1]) / 2);
  const matched = closings.filter(close => air <= close).length;
  return {
    classification: closings.length < 2 ? "Insufficient Data" : matched === closings.length ? "Likely" : matched > 0 ? "Possible" : "Ambitious",
    referenceClosingAir,
    records: comparable,
  };
}

export const historicalExplanations: Record<SeatOption["classification"], string> = {
  Likely: "Your AIR met the closing rank in every comparable prior year with a published record.",
  Possible: "Your AIR met the closing rank in some comparable prior years.",
  Ambitious: "Your AIR was higher than the closing rank in every comparable prior year.",
  "Insufficient Data": "Comparable published data are insufficient.",
  "Within published closing rank": "The entered rank met the published closing rank.",
  "Above published closing rank": "The entered rank exceeded the published closing rank.",
};
