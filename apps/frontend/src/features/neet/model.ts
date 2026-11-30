export const authorities = ["MCC", "Maharashtra CET Cell"] as const;
export const courses = ["MBBS", "BDS"] as const;
export const quotas = ["All India", "State", "Deemed", "Institutional", "Management", "Minority", "NRI", "Other"] as const;
export const ownerships = ["Government", "Government-aided", "Private", "Deemed", "Central"] as const;
export const rounds = ["Round 1", "Round 2", "Round 3", "Stray vacancy"] as const;
export const categories = ["Open", "EWS", "OBC-NCL", "SC", "ST", "Not specified"] as const;
export const stateCategories = ["Open", "EWS", "OBC", "SC", "ST", "VJ/DT", "NT", "SBC", "Other", "Not specified"] as const;
export const states = ["Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"] as const;
export const examYears = ["2027", "2026", "2025", "2024", "2023", "2022"] as const;
export const authorityQuotas: Record<typeof authorities[number], readonly typeof quotas[number][]> = {
  MCC: ["All India", "Deemed", "Institutional", "Management", "Minority", "NRI", "Other"],
  "Maharashtra CET Cell": ["State", "Institutional", "Management", "Minority", "NRI", "Other"],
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

export interface Catalogue {
  colleges: College[];
  options: SeatOption[];
  cutoffs: Cutoff[];
  version: string;
}

export const number = (value: number) => value.toLocaleString("en-IN");
export const fee = (paise: number | null) => paise == null ? "Not available" : new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
export const routes = {
  colleges: "/medical-colleges",
  cutoffs: "/neet-cutoffs", compare: "/compare-colleges", saved: "/shortlisted-colleges", choices: "/neet-choice-builder",
};
export type Tool = keyof typeof routes;
export function href(tool: Tool, student = false) {
  return student ? "/student/neet/" + tool : routes[tool];
}
