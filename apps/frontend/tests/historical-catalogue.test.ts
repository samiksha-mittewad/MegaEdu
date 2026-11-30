import { describe, expect, it } from "vitest";
import { toCatalogue } from "../src/features/neet/catalogue-contract";
import { href, routes } from "../src/features/neet/model";

describe("college guidance without automated recommendations", () => {
  it("keeps historical observations and source links without adding an inferred rank", () => {
    const catalogue = toCatalogue({ datasetVersion: "qa", colleges: [],
      options: [{ id: "option", collegeId: "college", authority: "MCC", course: "MBBS", quota: "All India", category: "Open", round: "Round 1" }],
      cutoffs: [{ optionId: "option", year: 2025, rankType: "AIR", openingRank: 120, closingRank: 200, sourceUrl: "https://mcc.nic.in/archive-ug/" }],
    });
    expect(catalogue.cutoffs[0]).toMatchObject({ year: 2025, open: 120, close: 200, verified: true });
    expect(catalogue.options[0]).not.toHaveProperty("estimatedClosingRank");
    expect(catalogue.options[0]).not.toHaveProperty("classification");
  });

  it("retains factual browsing and choice tools while omitting retired tools", () => {
    expect(Object.keys(routes)).toEqual(["colleges", "cutoffs", "compare", "saved", "choices"]);
    expect(href("colleges", true)).toBe("/student/neet/colleges");
  });
});
