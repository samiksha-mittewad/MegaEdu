import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { demoResults } from "../src/app/student/demo-results";

it("keeps sample results explicitly fictional and backed by bundled illustrations", () => {
  expect(demoResults.length).toBeGreaterThan(0);
  expect(new Set(demoResults.map(result => result.id)).size).toBe(demoResults.length);
  for (const result of demoResults) {
    expect(result.isDemo).toBe(true);
    expect(result.photoPath).toMatch(/^\/results\/demo-[\w-]+\.png$/);
    expect(existsSync(resolve("public", "." + result.photoPath))).toBe(true);
  }
});
