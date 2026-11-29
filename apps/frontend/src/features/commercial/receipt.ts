import { commercial, type Role, when } from "./client";

export async function downloadReceipt(role: Extract<Role, "admin" | "student">, paymentId: string) {
  const [data, { jsPDF }] = await Promise.all([
    commercial<{ number: string; issuedAt: string; paidAt: string; method: string; amountPaise: number; agreementId: string; studentName: string; packageName: string }>(role, "/receipts/" + paymentId),
    import("jspdf"),
  ]);
  const pdf = new jsPDF();
  pdf.setFillColor(19, 38, 65); pdf.rect(0, 0, 210, 40, "F");
  pdf.setTextColor(255); pdf.setFontSize(19); pdf.text("MEGA'S Education", 18, 20);
  pdf.setFontSize(12); pdf.text("Payment receipt", 18, 31);
  pdf.setTextColor(19, 38, 65);
  let y = 55;
  for (const [label, detail] of [
    ["Receipt number", data.number], ["Issued (IST)", when(data.issuedAt)], ["Student", data.studentName], ["Package", data.packageName],
    ["Agreement reference", data.agreementId], ["Paid (IST)", when(data.paidAt)], ["Method", data.method.replaceAll("_", " ")],
    ["Amount received", "INR " + (data.amountPaise / 100).toFixed(2)],
  ]) {
    pdf.setFont("helvetica", "bold"); pdf.text(label, 18, y);
    pdf.setFont("helvetica", "normal");
    const lines = pdf.splitTextToSize(detail, 115);
    pdf.text(lines, 73, y);
    y += Math.max(1, lines.length) * 6 + 5;
  }
  pdf.text("Receipt for a verified collection. Refunds are recorded separately.", 18, y + 8);
  pdf.save("MEGAS-receipt-" + data.number + ".pdf");
}
