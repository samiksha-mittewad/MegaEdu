import { z } from "zod";

export const authorities = ["MCC", "Maharashtra CET Cell"] as const;
export const courses = ["MBBS", "BDS"] as const;
export const quotas = ["All India", "State", "Deemed", "Institutional", "Management", "Minority", "NRI", "Other"] as const;
export const ownerships = ["Government", "Government-aided", "Private", "Deemed", "Central"] as const;
export const rounds = ["Round 1", "Round 2", "Round 3", "Stray vacancy"] as const;
export const categories = ["Open", "EWS", "OBC-NCL", "SC", "ST", "Not specified"] as const;
export const stateCategories = ["Open", "EWS", "OBC", "SC", "ST", "VJ/DT", "NT", "SBC", "Other", "Not specified"] as const;
export const states = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] as const;
export const examYears = ["2027", "2026", "2025", "2024", "2023", "2022"] as const;
export const classifications = ["Likely", "Possible", "Ambitious", "Insufficient Data", "Within published closing rank", "Above published closing rank"] as const;
export type Classification = typeof classifications[number];
export const explanations: Record<Classification, string> = {
  Likely: "Your rank is within a more favourable range in this demonstration.",
  Possible: "Your rank is near the illustrated historical closing range.",
  Ambitious: "This option may be more competitive in the illustrated data.",
  "Insufficient Data": "Comparable historical information is unavailable.",
  "Within published closing rank": "The entered rank met the published closing rank.",
  "Above published closing rank": "The entered rank exceeded the published closing rank.",
};

export const authorityQuotas: Record<typeof authorities[number], readonly typeof quotas[number][]> = {
  MCC: ["All India", "Deemed", "Institutional", "Management", "Minority", "NRI", "Other"],
  "Maharashtra CET Cell": ["State", "Institutional", "Management", "Minority", "NRI", "Other"],
};

const positive = z.string().trim().regex(/^[1-9]\d*$/, "Enter a positive whole number.")
  .refine(value => Number.isSafeInteger(Number(value)), "Enter a smaller number.");
const nonnegative = z.string().trim().regex(/^\d+$/, "Enter a non-negative whole number.")
  .refine(value => Number.isSafeInteger(Number(value)), "Enter a smaller number.");
export const predictionSchema = z.object({
  year: z.enum(examYears), air: positive, marks: z.union([z.literal(""), nonnegative]),
  categoryRank: z.union([z.literal(""), positive]), domicile: z.union([z.literal(""), z.enum(states)]),
  category: z.enum(categories), stateCategory: z.enum(stateCategories), pwd: z.boolean(), minority: z.boolean(), nri: z.boolean(),
  authority: z.enum(authorities), quota: z.union([z.literal(""), z.enum(quotas)]), round: z.union([z.literal(""), z.enum(rounds)]),
  course: z.enum(courses), states: z.array(z.enum(states)), ownership: z.array(z.enum(ownerships)),
  budget: z.union([z.literal(""), nonnegative.refine(value => Number.isSafeInteger(Number(value) * 100), "Enter a smaller budget.")]),
  location: z.string().trim().max(100),
}).refine(data => !data.quota || authorityQuotas[data.authority].includes(data.quota), { path: ["quota"], message: "Choose a quota listed for this authority." });
export type PredictionInput = z.infer<typeof predictionSchema>;
export const defaults: PredictionInput = {
  year: "2026", air: "", marks: "", categoryRank: "", domicile: "", category: "Not specified", stateCategory: "Not specified",
  pwd: false, minority: false, nri: false, authority: "MCC", quota: "", round: "", course: "MBBS", states: [], ownership: [], budget: "", location: "",
};

export interface College {
  id: string;
  name: string;
  city: string;
  state: string;
  ownership: typeof ownerships[number];
}

export interface SeatOption {
  id: string;
  collegeId: string;
  course: typeof courses[number];
  authority: typeof authorities[number];
  quota: typeof quotas[number];
  category: string;
  round: typeof rounds[number];
  tuitionPaise: number | null;
  intake: number | null;
  duration: string | null;
  estimatedClosingRank: number | null;
  classification: Classification;
}

export interface Cutoff {
  id: string;
  optionId: string;
  year: number;
  rankType: "AIR" | "State merit rank";
  open: number;
  close: number;
  source: string;
  verified: boolean;
}

export interface PredictionSession {
  id: string;
  createdAt: string;
  input: PredictionInput;
  optionIds: string[];
  dataset: string;
  limitation?: string | null;
  total?: number;
  historicalMatches?: Record<string, import("./historical").HistoricalMatch>;
}

export interface Catalogue {
  colleges: College[];
  options: SeatOption[];
  cutoffs: Cutoff[];
  version: string;
}

export interface PredictorService {
  catalogue(signal?: AbortSignal): Promise<Catalogue>;
  predict(input: PredictionInput, signal?: AbortSignal): Promise<PredictionSession>;
}

export interface StudentPredictorService {
  listHistory(signal?: AbortSignal): Promise<PredictionSession[]>;
  listSavedCollegeIds(signal?: AbortSignal): Promise<string[]>;
  setCollegeSaved(collegeId: string, saved: boolean, signal?: AbortSignal): Promise<void>;
}

export interface PredictionReportService {
  download(session: PredictionSession, shortlistedCollegeIds: string[], catalogue: Catalogue): Promise<void>;
}

export const number = (value: number) => value.toLocaleString("en-IN");
export const fee = (paise: number | null) => paise == null ? "Not available" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
export const disclaimer = "Synthetic demonstration data. No official cutoffs, eligibility decisions, admission probabilities or guarantees.";
export const routes = {
  predictor: "/neet-college-predictor", results: "/neet-college-predictor/results", colleges: "/medical-colleges",
  cutoffs: "/neet-cutoffs", compare: "/compare-colleges", saved: "/shortlisted-colleges", choices: "/neet-choice-builder", history: "/student/neet/history",
};
export type Tool = keyof typeof routes;
export function href(tool: Tool, student = false) {
  return student ? tool === "predictor" ? "/student/neet" : "/student/neet/" + tool : routes[tool];
}
