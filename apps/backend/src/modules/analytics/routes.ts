import type { PrismaClient } from "@prisma/client";
import type { Express } from "express";
import type { PortalAuthorization } from "../../authorization.js";
import { filters, reportingPeriods, sections, timezone } from "./period.js";
import { breakdown, readReport } from "./metrics.js";

const csvCell = (value: string | number | null) => typeof value === "number" ? String(value) :
  '"' + (value ?? "").replace(/^[\s]*[=+\-@\t\r\n]/, match => "'" + match).replaceAll('"', '""') + '"';

export function mountAnalytics(app: Express, db: PrismaClient, authorize: PortalAuthorization) {
  app.get("/api/v1/admin/analytics/catalogue", async (req, res) => {
    const actor = await authorize(req, res, "admin");
    if (!actor) return;
    res.json({ data: sections.filter(section => section !== "finance" || actor.role === "SUPER_ADMIN") });
  });

  app.get(["/api/v1/admin/analytics/report", "/api/v1/admin/analytics/export"], async (req, res) => {
    const actor = await authorize(req, res, "admin");
    if (!actor) return;
    const input = filters.safeParse(req.query);
    if (!input.success) {
      res.status(400).json({ error: { code: "INVALID_FILTERS", message: "Choose valid filters and a date range of 1 to 366 days." } });
      return;
    }
    const { section, from, to, cycle } = input.data;
    if (section === "finance" && actor.role !== "SUPER_ADMIN") {
      res.status(403).json({ error: { code: "FORBIDDEN", message: "Financial reporting requires super administrator access." } });
      return;
    }
    const exporting = req.path.endsWith("/export");
    const { current, previous } = reportingPeriods(from, to);
    const generatedAt = new Date().toISOString();
    const { rows, distribution } = await db.$transaction(async tx => {
      const result = await readReport(tx, section, current, previous, cycle);
      if (exporting || section === "finance") {
        await tx.auditLog.create({ data: {
          actorId: actor.id, action: exporting ? "ANALYTICS_CSV_EXPORT" : "ANALYTICS_FINANCE_VIEW",
          resourceType: "AnalyticsReport", resourceId: section, metadata: { from, to, cycle: cycle ?? null },
        } });
      }
      return { rows: result, distribution: await breakdown(tx, section, current, cycle) };
    }, { isolationLevel: "RepeatableRead", timeout: 10_000 });
    if (exporting) {
      const header = ["Report", "From (inclusive)", "To (inclusive)", "Timezone", "Admission cycle", "Generated at (UTC)", "Metric", "Unit", "Current", "Prior", "Change", "Definition"];
      const values = rows.map(row => [section, from, to, timezone, row.usesCycle ? cycle ?? null : null, generatedAt, row.label, row.unit, row.value, row.prior, row.change, row.definition]);
      if (distribution) {
        for (const group of distribution.rows) {
          values.push([section, from, to, timezone, section === "admissions" ? cycle ?? null : null, generatedAt, group.label, distribution.unit, group.value, null, null, distribution.title]);
        }
      }
      res.attachment(`megas-${section}-${from}-${to}.csv`).type("text/csv").send([header, ...values].map(row => row.map(csvCell).join(",")).join("\r\n"));
      return;
    }
    res.json({ data: rows, distribution, meta: { section, from, to, cycle: cycle ?? null, timezone, generatedAt, current, previous } });
  });
}
