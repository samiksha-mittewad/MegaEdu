import type { Catalogue, College, Cutoff, SeatOption } from "./model";
import { officialCatalogueSchema } from "./historical";
import officialData from "./official-data.json";

const colleges: College[] = [
  { id: "demo-sahyadri", name: "Sahyadri Medical Institute", city: "Pune", state: "Maharashtra", ownership: "Government" },
  { id: "demo-vidarbha", name: "Vidarbha Health Sciences College", city: "Akola", state: "Maharashtra", ownership: "Private" },
  { id: "demo-konkan", name: "Konkan Dental Institute", city: "Ratnagiri", state: "Maharashtra", ownership: "Government-aided" },
  { id: "demo-dakshin", name: "Dakshin Medical Academy", city: "Bengaluru", state: "Karnataka", ownership: "Deemed" },
  { id: "demo-narmada", name: "Narmada Medical College", city: "Bhopal", state: "Madhya Pradesh", ownership: "Central" },
  { id: "demo-aravalli", name: "Aravalli Dental College", city: "Jaipur", state: "Rajasthan", ownership: "Private" },
];

const options: SeatOption[] = [
  { id: "sahyadri-aiq", collegeId: "demo-sahyadri", course: "MBBS", authority: "MCC", quota: "All India", category: "Open", round: "Round 1", tuitionPaise: 11800000, intake: 120, duration: "5½ years", estimatedClosingRank: 18200, classification: "Possible" },
  { id: "sahyadri-state", collegeId: "demo-sahyadri", course: "MBBS", authority: "Maharashtra CET Cell", quota: "State", category: "Open", round: "Round 1", tuitionPaise: 11800000, intake: 120, duration: "5½ years", estimatedClosingRank: null, classification: "Likely" },
  { id: "vidarbha-management", collegeId: "demo-vidarbha", course: "MBBS", authority: "Maharashtra CET Cell", quota: "Management", category: "Open", round: "Round 2", tuitionPaise: 98500000, intake: 100, duration: "5½ years", estimatedClosingRank: null, classification: "Possible" },
  { id: "konkan-state", collegeId: "demo-konkan", course: "BDS", authority: "Maharashtra CET Cell", quota: "State", category: "OBC", round: "Round 2", tuitionPaise: 24500000, intake: 60, duration: "5 years", estimatedClosingRank: null, classification: "Likely" },
  { id: "dakshin-deemed", collegeId: "demo-dakshin", course: "MBBS", authority: "MCC", quota: "Deemed", category: "Open", round: "Round 2", tuitionPaise: 145000000, intake: 150, duration: "5½ years", estimatedClosingRank: 86500, classification: "Likely" },
  { id: "narmada-aiq", collegeId: "demo-narmada", course: "MBBS", authority: "MCC", quota: "All India", category: "Open", round: "Round 1", tuitionPaise: 7900000, intake: 125, duration: "5½ years", estimatedClosingRank: 9200, classification: "Ambitious" },
  { id: "vidarbha-nri", collegeId: "demo-vidarbha", course: "MBBS", authority: "MCC", quota: "NRI", category: "NRI", round: "Round 3", tuitionPaise: null, intake: null, duration: "5½ years", estimatedClosingRank: null, classification: "Insufficient Data" },
  { id: "aravalli-bds", collegeId: "demo-aravalli", course: "BDS", authority: "MCC", quota: "Deemed", category: "Open", round: "Round 1", tuitionPaise: 38000000, intake: 80, duration: "5 years", estimatedClosingRank: 110200, classification: "Possible" },
];

const cutoffs: Cutoff[] = options.flatMap((option, index) => option.classification === "Insufficient Data" ? [] : [2023, 2024, 2025].map((year, offset) => {
  const close = (option.estimatedClosingRank ?? (index + 1) * 2400) - 920 + offset * (205 + index * 65);
  return { id: `${option.id}-${year}`, optionId: option.id, year, rankType: option.authority === "MCC" ? "AIR" : "State merit rank", open: Math.floor(close * .7), close, source: "MEGA’S synthetic fixture", verified: false };
}));

export const demoCatalogue: Catalogue = { colleges, options, cutoffs, version: "demo-v1" };
const official = officialCatalogueSchema.parse(officialData);
export const officialMode = official.cutoffs.length > 0;
export const catalogue: Catalogue = officialMode ? {
  ...official,
  options: official.options.map(option => ({ ...option, classification: "Insufficient Data", estimatedClosingRank: null })),
} : demoCatalogue;
const collegesById = new Map(catalogue.colleges.map(college => [college.id, college]));
const optionsById = new Map(catalogue.options.map(option => [option.id, option]));
export const findCollege = (id: string) => collegesById.get(id);
export const findOption = (id: string) => optionsById.get(id);
