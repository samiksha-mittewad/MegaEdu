import type { Catalogue, College, Cutoff, SeatOption } from "./model";

export type PublishedCutoff = {
  optionId: string;
  year: number;
  rankType: Cutoff["rankType"];
  openingRank: number;
  closingRank: number;
  sourceUrl: string;
};
export type PublishedCatalogue = {
  datasetVersion: string | null;
  colleges: College[];
  options: Omit<SeatOption, "classification" | "estimatedClosingRank" | "tuitionPaise" | "intake" | "duration">[];
  cutoffs: PublishedCutoff[];
};

export function toCutoff(row: PublishedCutoff): Cutoff {
  return {
    id: `${row.optionId}-${row.year}-${row.rankType}`, optionId: row.optionId, year: row.year,
    rankType: row.rankType, open: row.openingRank, close: row.closingRank, source: row.sourceUrl, verified: true,
  };
}
export function toCatalogue(data: PublishedCatalogue): Catalogue {
  return {
    version: data.datasetVersion ?? "",
    colleges: data.colleges,
    options: data.options.map(option => ({ ...option, tuitionPaise: null, intake: null, duration: null, classification: "Insufficient Data", estimatedClosingRank: null })),
    cutoffs: data.cutoffs.map(toCutoff),
  };
}
