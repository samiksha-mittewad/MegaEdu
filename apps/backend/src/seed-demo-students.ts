import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

if (process.env.NODE_ENV === "production") throw new Error("Demo records are for local development.");
const db = new PrismaClient();
const folder = resolve(process.env.STUDENT_DOCUMENT_DIR ?? ".private-documents");

function samplePdf(name: string, exam: string, marks: number) {
  const stream = `BT /F1 18 Tf 62 730 Td (DEMO - Sample academic record) Tj 0 -36 Td /F1 12 Tf (${name} | ${exam} | ${marks}%) Tj 0 -25 Td (Fictional data for software demonstration only.) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = Buffer.byteLength(pdf);
  return Buffer.from(pdf + `xref\n0 6\n0000000000 65535 f \n${offsets.map(offset => String(offset).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
}

try {
  await mkdir(folder, { recursive: true });
  const type = await db.documentType.upsert({ where: { slug: "demo-scorecard" }, create: { slug: "demo-scorecard", name: "Demo scorecard" }, update: {} });
  const examples = [
    { name: "Piyush Demo", city: "Akola", exam: "NEET", marks: 88.5, file: true },
    { name: "Aditi Demo", city: "Pune", exam: "JEE", marks: 94, file: true },
    { name: "Kabir Demo", city: "Nagpur", exam: "MHT-CET", marks: 72, file: false },
  ];
  for (const [index, example] of examples.entries()) {
    const id = "demo-directory-student-" + (index + 1);
    const user = await db.user.upsert({ where: { id }, update: {}, create: { id, email: id + "@example.test", name: example.name, emailVerified: true } });
    const data = { firstName: example.name, city: example.city, state: "Maharashtra", examName: example.exam, marksPercent: example.marks, profileCompletion: 100 };
    const profile = await db.studentProfile.upsert({ where: { userId: user.id }, update: data, create: { ...data, userId: user.id } });
    if (!example.file) continue;
    const objectKey = `d0000000-0000-4000-8000-00000000000${index + 1}.pdf`;
    const pdf = samplePdf(example.name, example.exam, example.marks);
    await writeFile(resolve(folder, objectKey), pdf, { mode: 0o600 });
    await db.studentDocument.upsert({ where: { id: id + "-scorecard" }, update: { sizeBytes: pdf.length }, create: {
      id: id + "-scorecard", studentId: profile.id, typeId: type.id, objectKey, originalName: "DEMO-scorecard.pdf", mimeType: "application/pdf", sizeBytes: pdf.length,
    } });
  }
  console.log("Seeded three demo students and two sample PDFs.");
} finally {
  await db.$disconnect();
}
