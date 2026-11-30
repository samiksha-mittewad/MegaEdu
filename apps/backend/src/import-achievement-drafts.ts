import "dotenv/config";
import { readFile, stat } from "node:fs/promises";
import { PrismaClient } from "@prisma/client";
import { importAchievementDrafts } from "./modules/public-site/media.js";

const db = new PrismaClient();
try {
  const path = process.argv[2];
  if (!path) throw new Error();
  const info = await stat(path);
  if (!info.isFile() || info.size > 128 * 1024) throw new Error();
  const rows = (await readFile(path, "utf8")).trim().split(/\r?\n/).slice(1);
  const data = rows.map(row => {
    const [displayName, college, course] = row.split("\t");
    if (!displayName?.trim() || !college?.trim()) throw new Error();
    return { displayName, college, course: course ?? "", description: "", year: null, mediaId: null };
  });
  const result = await importAchievementDrafts(db, data);
  console.log(`Private drafts added: ${result.count}. Existing import records were preserved.`);
} catch {
  console.error("Could not import private drafts. Check the file format, database and approved environment.");
  process.exitCode = 1;
} finally { await db.$disconnect(); }
