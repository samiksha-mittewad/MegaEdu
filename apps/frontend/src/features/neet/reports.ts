import { jsPDF } from "jspdf";
import { type PredictionReportService, type PredictionSession, disclaimer } from "./model";

function createDocument(title: string, historical: boolean) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = 31;
  let page = 0;
  function header() {
    doc.setFillColor(16, 35, 63);
    doc.rect(0, 0, 210, 22, "F");
    doc.setTextColor(255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("MEGA'S Education", 15, 9);
    doc.setFontSize(9);
    doc.text(historical ? "HISTORICAL COMPARISON — NOT OFFICIAL ADMISSION GUIDANCE" : "DEMONSTRATION REPORT — NOT OFFICIAL ADMISSION GUIDANCE", 15, 16);
    doc.setTextColor(35, 52, 74);
    page++;
    y = 31;
  }
  function write(text: string, heading = false) {
    doc.setFont("helvetica", heading ? "bold" : "normal");
    doc.setFontSize(heading ? 13 : 10);
    const lines = doc.splitTextToSize(text.replace(/[’]/g, "'"), 180) as string[];
    for (const line of lines) {
      if (y > 275) { doc.addPage(); header(); doc.setFont("helvetica", heading ? "bold" : "normal"); doc.setFontSize(heading ? 13 : 10); }
      doc.text(line, 15, y);
      y += heading ? 7 : 5.5;
    }
    if (heading) y += 2;
  }
  function table(columns: string[], rows: string[][]) {
    const width = 180 / columns.length;
    const linesFor = (cell: string) => doc.splitTextToSize(cell, width - 6) as string[];
    function row(values: string[], isHeader = false) {
      doc.setFont("helvetica", isHeader ? "bold" : "normal");
      doc.setFontSize(9);
      const wrapped = values.map(linesFor);
      const height = Math.max(...wrapped.map(lines => lines.length)) * 4.5 + 5;
      if (isHeader) {
        doc.setFillColor(237, 242, 255);
        doc.rect(15, y, 180, height, "F");
      }
      wrapped.forEach((lines, index) => {
        lines.forEach((line, lineIndex) => doc.text(line, 18 + index * width, y + 5 + lineIndex * 4.5));
      });
      y += height;
      doc.setDrawColor(216, 224, 232);
      doc.line(15, y, 195, y);
    }
    if (y > 245) { doc.addPage(); header(); }
    row(columns, true);
    for (const values of rows) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      const height = Math.max(...values.map(value => linesFor(value).length)) * 4.5 + 5;
      if (y + height > 275) { doc.addPage(); header(); row(columns, true); }
      row(values);
    }
    y += 6;
  }
  header();
  write(title, true);
  write("Generated: " + new Date().toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium" }));
  return { write, table, save(filename: string) {
    for (let index = 1; index <= page; index++) {
      doc.setPage(index);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.text(`${historical ? "Historical observations" : "Synthetic data"} | Page ${index} of ${page}`, 15, 289);
    }
    doc.save(filename);
  } };
}

export async function exportReport(session: PredictionSession, shortlist: string[], catalogue: import("./model").Catalogue) {
  const findCollege = (id: string) => catalogue.colleges.find(row => row.id === id);
  const findOption = (id: string) => catalogue.options.find(row => row.id === id);
  const report = createDocument("NEET UG college planning report", Boolean(session.historicalMatches));
  const { input } = session;
  report.write(`NEET ${input.year} | AIR ${input.air} | ${input.course} | ${input.authority}`);
  report.write([input.quota || "Any quota", input.round || "Any round", input.ownership.join(", "), input.states.join(", "), input.location, input.budget ? `INR ${input.budget} annual tuition cap` : ""].filter(Boolean).join(" | "));
  report.write(session.historicalMatches ? "Historical comparison" : "Demonstration recommendations", true);
  if (!session.optionIds.length) report.write("No examples matched the selected preferences.");
  const recommendations = session.optionIds.flatMap(id => {
    const option = findOption(id);
    if (!option) return [];
    const college = findCollege(option.collegeId);
    const match = session.historicalMatches?.[id];
    const history = match?.records ?? catalogue.cutoffs.filter(row => row.optionId === id);
    return [[college?.name ?? "Not available", `${option.course} / ${option.quota}`, match?.classification ?? option.classification,
      history.length ? history.map(row => `${row.year}: ${row.close} (${row.rankType})`).join(" / ") : "Not available"]];
  });
  if (recommendations.length) report.table([session.historicalMatches ? "College" : "College (fictional)", "Course / quota", "Classification", "Historical closing ranks"], recommendations);
  report.write("Shortlisted colleges", true);
  report.write(shortlist.map(id => findCollege(id)?.name).filter(Boolean).join(", ") || "No colleges saved.");
  report.write("About the data", true);
  report.write(`Dataset: ${session.dataset}. ${session.historicalMatches ? "Published closing AIR for the completed cohort and earlier comparable years. Historical classifications are not probabilities or admission guarantees." : disclaimer} Fees are annual tuition only. Check MCC and Maharashtra CET Cell for official notices.`);
  if (session.historicalMatches) {
    report.write("Official publications", true);
    for (const publication of new Set(Object.values(session.historicalMatches).flatMap(match => match.records.map(row => row.source)))) report.write(publication);
  }
  report.save(session.historicalMatches ? "megas-neet-historical-comparison.pdf" : "megas-neet-demonstration-report.pdf");
}

export const demoReportService: PredictionReportService = { download: exportReport };
