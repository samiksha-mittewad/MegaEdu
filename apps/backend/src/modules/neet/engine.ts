import type { Cutoff, PredictionInput } from "./schema.js";

export function compareCutoffs(rows: Cutoff[], request: Pick<PredictionInput, "year" | "rank" | "rankType">) {
  const comparable = rows.filter(row => row.rankType === request.rankType && row.year <= request.year).sort((a,b) => b.year - a.year);
  const completed = comparable.find(row => row.year === request.year);
  if (completed) {
    return {
      mode: "historical", classification: request.rank <= completed.closingRank ? "Within published closing rank" : "Above published closing rank",
      actualClosingRank: completed.closingRank, estimatedClosingRank: null, range: null, records: comparable,
      explanation: "Compares the entered rank with a published allotment cutoff for the exact cohort.",
    };
  }

  // Baselines are evaluated offline. No forecast is published before review of real backtesting.
  return {
    mode: "insufficient_data", classification: "Insufficient Data", actualClosingRank: null, estimatedClosingRank: null,
    range: null, records: comparable,
    explanation: comparable.length
      ? "Prior-year records exist. Forecasts require validation on official historical data before use."
      : "No comparable published cutoff exists for this rank type and year.",
  };
}
