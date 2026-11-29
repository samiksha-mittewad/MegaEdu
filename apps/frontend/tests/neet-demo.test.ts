import { describe, expect, it } from "vitest";
import { initial, parseCsv, rowKey, validateRecord } from "../src/features/neet/admin-model";
import { demoCatalogue as catalogue } from "../src/features/neet/fixtures";
import { authorityQuotas, defaults, predictionSchema } from "../src/features/neet/model";
import { demoService } from "../src/features/neet/service";
import { matchHistoricalAir, officialCatalogueSchema } from "../src/features/neet/historical";

describe("NEET demonstration", () => {
  it("requires a safe positive AIR and distinct authority quota choices", () => {
    expect(predictionSchema.safeParse({ ...defaults, marks: "400" }).success).toBe(false);
    for (const air of ["0", "-10", "1.5", "9007199254740992"]) expect(predictionSchema.safeParse({ ...defaults, air }).success).toBe(false);
    expect(predictionSchema.safeParse({ ...defaults, air: "12", quota: "State" }).success).toBe(false);
    expect(predictionSchema.safeParse({ ...defaults, air: "12000", authority: "Maharashtra CET Cell", quota: "State" }).success).toBe(true);
  });

  it("returns only matching options and never treats an unknown fee as zero", async () => {
    const result = await demoService.predict({ ...defaults, air: "17800", budget: "100000" });
    expect(result.optionIds).toEqual(["narmada-aiq"]);
    expect((await demoService.predict({ ...defaults, air: "17800", quota: "NRI", budget: "1" })).optionIds).toEqual([]);
    expect((await demoService.predict({ ...defaults, air: "17800", course: "BDS", authority: "Maharashtra CET Cell", stateCategory: "OBC" })).optionIds).toEqual(["konkan-state"]);
    expect((await demoService.predict({ ...defaults, air: "17800", course: "BDS", authority: "Maharashtra CET Cell", stateCategory: "SC" })).optionIds).toEqual([]);
  });

  it("keeps comparisons separate by rank type and labels every historical row synthetic", () => {
    for (const option of catalogue.options) {
      const types = new Set(catalogue.cutoffs.filter(row => row.optionId === option.id).map(row => row.rankType));
      expect(types.size).toBeLessThanOrEqual(1);
      expect(authorityQuotas[option.authority]).toContain(option.quota);
      if (types.has("State merit rank")) expect(option.estimatedClosingRank).toBeNull();
    }
    expect(catalogue.cutoffs.every(row => !row.verified && row.source.includes("synthetic") && row.open <= row.close)).toBe(true);
  });

  it("parses quoted CSV fields and rejects malformed input", () => {
    expect(parseCsv('\uFEFFcode,name\r\ndemo-one,"A, \\"college\\""'.replaceAll('\\"', '""'))).toEqual([["code","name"],["demo-one",'A, "college"']]);
    expect(() => parseCsv('code,name\nexample,"unclosed')).toThrow("Unclosed quoted");
  });

  it("validates admin references, rank ordering and normalized duplicate keys", () => {
    const row = initial.cutoffs[0];
    const codes = initial.colleges.map(college => college.code);
    expect(validateRecord("cutoffs", row, codes).data).toEqual(row);
    expect(validateRecord("cutoffs", { ...row, collegeCode: "unknown" }, codes).errors).toHaveProperty("collegeCode");
    expect(validateRecord("cutoffs", { ...row, opening: "99999999" }, codes).errors).toHaveProperty("closing");
    expect(rowKey("cutoffs", { ...row, collegeCode: row.collegeCode.toUpperCase() })).toBe(rowKey("cutoffs", row));
  });
});

describe("historical AIR matching", () => {
  const row = (year: number, close: number, rankType: "AIR" | "State merit rank" = "AIR") => ({
    id: "test-" + year + "-" + rankType.toLowerCase().replaceAll(" ", "-"), optionId: "test-seat", year, rankType,
    open: 1, close, source: "https://mcc.nic.in/archive-ug/", verified: true,
  });

  it("compares like-for-like AIR and excludes target cycle and unverified rows", () => {
    const rows = [row(2022, 100), row(2024, 200), row(2026, 1000), row(2025, 500, "State merit rank"), { ...row(2023, 500), verified: false }];
    expect(matchHistoricalAir(rows, "test-seat", 100, 2026)).toMatchObject({ classification: "Likely", referenceClosingAir: 150 });
    expect(matchHistoricalAir(rows, "test-seat", 150, 2026)).toMatchObject({ classification: "Possible", referenceClosingAir: 150 });
    expect(matchHistoricalAir(rows, "test-seat", 201, 2026)).toMatchObject({ classification: "Ambitious" });
    expect(matchHistoricalAir(rows, "test-seat", 201, 2027).classification).toBe("Possible");
    expect(matchHistoricalAir(rows, "test-seat", 100, 2024).classification).toBe("Insufficient Data");
    expect(matchHistoricalAir(rows, "other", 100, 2027).referenceClosingAir).toBeNull();
  });

  it("rejects unofficial URLs and duplicate or inverted cutoff entries", () => {
    const catalogue = {
      version: "test",
      colleges: [{ id: "test-college", name: "Synthetic validator test", city: "Test", state: "Maharashtra", ownership: "Government" }],
      options: [{ id: "test-seat", collegeId: "test-college", course: "MBBS", authority: "MCC", quota: "All India", round: "Round 1", category: "Open", tuitionPaise: null, intake: null, duration: null }],
      cutoffs: [row(2022, 100)],
    };
    expect(officialCatalogueSchema.safeParse(catalogue).success).toBe(true);
    for (const cutoffs of [
      [{ ...row(2022, 100), source: "https://mcc.nic.in.example.test/cutoffs.pdf" }],
      [{ ...row(2022, 100), open: 101 }],
      [row(2022, 100), { ...row(2022, 100), id: "duplicate" }],
    ]) expect(officialCatalogueSchema.safeParse({ ...catalogue, cutoffs }).success).toBe(false);
  });
});
