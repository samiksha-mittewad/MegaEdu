import { z } from "zod";
import { demoCatalogue as catalogue } from "./fixtures";

const findOption = (id: string) => catalogue.options.find(option => option.id === id);
import { authorities, authorityQuotas, courses, ownerships, quotas, rounds } from "./model";

export type DraftRecord = Record<string, string>;
const text = z.string().trim().min(1, "Enter a value.").max(300, "Use 300 characters or fewer.");
const identifier = z.string().trim().regex(/^[a-zA-Z0-9-]+$/, "Use letters, numbers and hyphens.").max(80);
const integer = z.string().regex(/^\d+$/, "Enter a non-negative whole number.").refine(value => Number.isSafeInteger(Number(value)), "Value is too large.");
const rank = integer.refine(value => Number(value) > 0, "Enter a positive rank.");
const year = z.string().regex(/^20\d\d$/, "Enter a four-digit year.");
const option = { collegeCode: identifier, course: z.enum(courses), year, authority: z.enum(authorities), quota: z.enum(quotas), category: text };
export const recordSchemas = {
  colleges: z.object({ code: identifier, name: text, city: text, state: text, ownership: z.enum(ownerships), course: z.enum(courses) }),
  cutoffs: z.object({ ...option, round: z.enum(rounds), rankType: z.enum(["AIR", "State merit rank"]), opening: rank, closing: rank, source: text }),
  seats: z.object({ ...option, count: integer }),
  fees: z.object({ collegeCode: identifier, course: z.enum(courses), year, tuition: integer, hostel: z.union([z.literal(""), integer]), other: z.union([z.literal(""), integer]), source: text }),
  rules: z.object({ year, authority: z.enum(authorities), quota: z.enum(quotas), rule: text, source: text }),
};

export type RecordKind = keyof typeof recordSchemas;
export const kinds = Object.keys(recordSchemas) as RecordKind[];
export const labels: Record<RecordKind, string> = {
  colleges: "Medical colleges", cutoffs: "Historical cutoffs", seats: "Seat matrix", fees: "Fees", rules: "Eligibility rules",
};
export const fieldLabels: Record<string, string> = {
  code: "College code", collegeCode: "College code", name: "College name", city: "City", state: "State", ownership: "Ownership", course: "Course", year: "Admission year",
  authority: "Authority", quota: "Quota", category: "Seat category", round: "Round", rankType: "Rank type", opening: "Opening rank", closing: "Closing rank", source: "Source reference",
  count: "Seat count", tuition: "Annual tuition (INR)", hostel: "Annual hostel fees (INR, optional)", other: "Other charges (INR, optional)", rule: "Development rule description",
};
export const fieldOptions: Record<string, readonly string[]> = { ownership: ownerships, course: courses, authority: authorities, quota: quotas, round: rounds, rankType: ["AIR", "State merit rank"] };
export const fieldsFor = (kind: RecordKind) => Object.keys(recordSchemas[kind].shape);
export function validateRecord(kind: RecordKind, values: DraftRecord, knownCodes: string[]) {
  const parsed = recordSchemas[kind].safeParse(values);
  if (!parsed.success) return { errors: Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])) };
  const data = parsed.data as DraftRecord;
  const authority = authorities.find(value => value === data.authority);
  if (authority && data.quota && !authorityQuotas[authority].some(quota => quota === data.quota)) return { errors: { quota: "This quota is outside the authority’s demonstration configuration." } };
  if (data.collegeCode && !knownCodes.includes(data.collegeCode)) return { errors: { collegeCode: "Choose a code listed in Medical colleges." } };
  if (kind === "cutoffs" && Number(data.opening) > Number(data.closing)) return { errors: { closing: "Closing rank must be at least the opening rank." } };
  return { data };
}

const office = (option: typeof catalogue.options[number]) => ({ collegeCode: option.collegeId, course: option.course, authority: option.authority, quota: option.quota, category: option.category });
export const initial: Record<RecordKind, DraftRecord[]> = {
  colleges: catalogue.colleges.map(college => ({ code: college.id, name: college.name, city: college.city, state: college.state, ownership: college.ownership, course: catalogue.options.find(option => option.collegeId === college.id)?.course ?? "MBBS" })),
  cutoffs: catalogue.cutoffs.flatMap(row => { const option = findOption(row.optionId); return option ? [{ ...office(option), year: String(row.year), round: option.round, rankType: row.rankType, opening: String(row.open), closing: String(row.close), source: row.source }] : []; }),
  seats: catalogue.options.flatMap(option => option.intake === null ? [] : [{ ...office(option), year: "2025", count: String(option.intake) }]),
  fees: catalogue.options.flatMap(option => option.tuitionPaise === null ? [] : [{ collegeCode: option.collegeId, course: option.course, year: "2025", tuition: String(option.tuitionPaise / 100), hostel: "", other: "", source: "Synthetic fixture" }]).filter((row,index,all) => all.findIndex(item => item.collegeCode === row.collegeCode && item.course === row.course) === index),
  rules: [],
};

const keys: Record<RecordKind, string[]> = {
  colleges: ["code","course"], cutoffs: ["collegeCode","course","year","authority","quota","category","round","rankType"],
  seats: ["collegeCode","course","year","authority","quota","category"], fees: ["collegeCode","course","year"], rules: ["year","authority","quota"],
};
export function rowKey(kind: RecordKind, row: DraftRecord) {
  return JSON.stringify(keys[kind].map(key => row[key]?.trim().toLowerCase()));
}

export function parseCsv(input: string) {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", quoted = false, closed = false;
  const text = input.replace(/^\uFEFF/, "");
  function finishCell() { row.push(cell); cell = ""; closed = false; }
  function finishRow() { finishCell(); if (row.some(value => value.trim())) rows.push(row); row = []; }
  for (let index = 0; index < text.length; index++) {
    const value = text[index];
    if (quoted) {
      if (value === '"' && text[index+1] === '"') { cell += '"'; index++; }
      else if (value === '"') { quoted = false; closed = true; }
      else cell += value;
    } else if (value === ",") finishCell();
    else if (value === "\n" || value === "\r") { finishRow(); if (value === "\r" && text[index+1] === "\n") index++; }
    else if (closed) throw new Error("Unexpected content after a quoted CSV field.");
    else if (value === '"' && !cell) quoted = true;
    else if (value === '"') throw new Error("Unexpected quote in CSV field.");
    else cell += value;
  }
  if (quoted) throw new Error("Unclosed quoted CSV field.");
  finishRow();
  return rows;
}
