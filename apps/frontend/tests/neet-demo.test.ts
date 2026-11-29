import { describe, expect, it } from "vitest";
import { initial, parseCsv, rowKey, validateRecord } from "../src/features/neet/admin-model";
import { catalogue } from "../src/features/neet/fixtures";
import { authorityQuotas, defaults, predictionSchema } from "../src/features/neet/model";
import { demoService } from "../src/features/neet/service";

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
