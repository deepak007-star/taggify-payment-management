import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { formatDate, formatDateTime, formatINR, type ReportResult } from "@taggify/shared";

/**
 * Exports (PRD 11): Excel, PDF and CSV generated on the server so permissions and filters
 * always apply. Every file carries title, date basis, filters, generation time and currency.
 */

function cellText(r: ReportResult, key: string, value: string | number | null): string {
  const c = r.columns.find((x) => x.key === key)!;
  if (value === null || value === undefined || value === "") return "";
  if (c.kind === "money") return formatINR(value);
  if (c.kind === "date") return formatDate(String(value));
  return String(value);
}

export function toCsv(r: ReportResult): string {
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines: string[] = [];
  lines.push(esc(r.title));
  lines.push(`Date basis,${esc(r.dateBasis)}`);
  for (const f of r.filters) lines.push(`${esc(f.label)},${esc(f.value)}`);
  lines.push(`Generated,${esc(formatDateTime(r.generatedAt))} IST`);
  lines.push(`Currency,${r.currency}`);
  lines.push("");
  lines.push(r.columns.map((c) => esc(c.label)).join(","));
  for (const row of r.rows) {
    // Keep numeric accuracy: money as plain decimals, dates as DD-MM-YYYY.
    lines.push(r.columns.map((c) => esc(c.kind === "money" ? String(row[c.key] ?? "") : cellText(r, c.key, row[c.key] ?? null))).join(","));
  }
  if (Object.keys(r.totals).length) {
    lines.push(r.columns.map((c, i) => (i === 0 ? "Total" : c.key in r.totals ? String(r.totals[c.key]) : "")).map(esc).join(","));
  }
  return "\uFEFF" + lines.join("\r\n");
}

export async function toXlsx(r: ReportResult): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Taggify Payment Management";
  const ws = wb.addWorksheet(r.title.slice(0, 31));
  ws.addRow([r.title]).font = { bold: true, size: 14 };
  ws.addRow(["Date basis", r.dateBasis]);
  for (const f of r.filters) ws.addRow([f.label, f.value]);
  ws.addRow(["Generated", `${formatDateTime(r.generatedAt)} IST`]);
  ws.addRow(["Currency", r.currency]);
  ws.addRow([]);
  const header = ws.addRow(r.columns.map((c) => c.label));
  header.font = { bold: true };
  header.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFF8FA" } };
    cell.border = { bottom: { style: "thin", color: { argb: "FFC9E3E7" } } };
  });
  for (const row of r.rows) {
    const excelRow = ws.addRow(
      r.columns.map((c) => {
        const v = row[c.key];
        if (v === null || v === undefined || v === "") return null;
        if (c.kind === "money") return Number(v);
        if (c.kind === "int") return Number(v);
        if (c.kind === "date") return new Date(`${String(v).slice(0, 10)}T00:00:00Z`);
        return String(v);
      }),
    );
    r.columns.forEach((c, i) => {
      const cell = excelRow.getCell(i + 1);
      if (c.kind === "money") cell.numFmt = '"₹"#,##,##0.00';
      if (c.kind === "date") cell.numFmt = "dd-mm-yyyy";
    });
  }
  if (Object.keys(r.totals).length) {
    const totalRow = ws.addRow(r.columns.map((c, i) => (i === 0 ? "Total" : c.key in r.totals ? Number(r.totals[c.key]) : null)));
    totalRow.font = { bold: true };
    r.columns.forEach((c, i) => {
      if (c.kind === "money") totalRow.getCell(i + 1).numFmt = '"₹"#,##,##0.00';
    });
  }
  ws.columns.forEach((column, i) => {
    const c = r.columns[i];
    column.width = c ? Math.max(12, Math.min(40, c.label.length + 4)) : 18;
    if (c && (c.kind === "money" || c.kind === "int")) column.alignment = { horizontal: "right" };
  });
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out as ArrayBuffer);
}

export function toPdf(r: ReportResult): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const landscape = r.columns.length > 6;
    const doc = new PDFDocument({ size: "A4", layout: landscape ? "landscape" : "portrait", margin: 36 });
    const chunks: Buffer[] = [];
    doc.on("data", (c: Buffer) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Built-in Helvetica lacks the rupee glyph; write "Rs." in PDF output.
    const rupee = (s: string) => s.replace("₹", "Rs. ");

    doc.font("Helvetica-Bold").fontSize(14).text(r.title);
    doc.font("Helvetica").fontSize(9).fillColor("#56676B");
    doc.text(`Date basis: ${r.dateBasis}`);
    for (const f of r.filters) doc.text(`${f.label}: ${f.value}`);
    doc.text(`Generated: ${formatDateTime(r.generatedAt)} IST · Currency: ${r.currency}`);
    doc.moveDown(0.8);
    doc.fillColor("#202A2D");

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const weights = r.columns.map((c) => (c.kind === "money" ? 1.1 : c.kind === "date" ? 0.9 : c.kind === "int" ? 0.7 : 1.4));
    const totalW = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / totalW) * pageWidth);
    const rowH = 16;
    const x0 = doc.page.margins.left;

    const drawRow = (values: string[], opts: { bold?: boolean; fill?: string } = {}) => {
      if (doc.y + rowH > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        drawHeader();
      }
      const y = doc.y;
      if (opts.fill) doc.rect(x0, y - 2, pageWidth, rowH).fill(opts.fill).fillColor("#202A2D");
      doc.font(opts.bold ? "Helvetica-Bold" : "Helvetica").fontSize(8);
      let x = x0;
      values.forEach((v, i) => {
        const c = r.columns[i]!;
        const align = c.kind === "money" || c.kind === "int" ? "right" : "left";
        doc.text(rupee(v), x + 3, y, { width: widths[i]! - 6, align, lineBreak: false, ellipsis: true });
        x += widths[i]!;
      });
      doc.y = y + rowH;
      doc.moveTo(x0, doc.y - 2).lineTo(x0 + pageWidth, doc.y - 2).strokeColor("#C9E3E7").lineWidth(0.5).stroke();
    };
    const drawHeader = () => drawRow(r.columns.map((c) => c.label), { bold: true, fill: "#EFF8FA" });

    drawHeader();
    for (const row of r.rows) drawRow(r.columns.map((c) => cellText(r, c.key, row[c.key] ?? null)));
    if (Object.keys(r.totals).length) {
      drawRow(r.columns.map((c, i) => (i === 0 ? "Total" : c.key in r.totals ? (c.kind === "money" ? formatINR(r.totals[c.key]!) : String(r.totals[c.key])) : "")), { bold: true });
    }
    if (r.rows.length === 0) doc.moveDown().font("Helvetica").fontSize(9).text("No records match the selected filters.");
    doc.end();
  });
}
