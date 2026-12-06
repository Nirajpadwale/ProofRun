import fs from "fs";
import path from "path";

function escapePdfText(input: string): string {
  return input
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .replace(/[^\x20-\x7E]/g, " ");
}

/**
 * Generates a clean, valid single-page PDF containing readable text streams
 * so both pdf-parse and browser PDF viewers render all invoice fields clearly.
 */
export function buildSimplePdfBuffer(lines: string[]): Buffer {
  const textCommands: string[] = ["BT", "/F1 11 Tf", "50 760 Td", "15 TL"];

  lines.forEach((line, index) => {
    const safe = escapePdfText(line);
    if (index === 0) {
      textCommands.push(`/F1 16 Tf (${safe}) Tj /F1 11 Tf`);
    } else {
      textCommands.push(`T* (${safe}) Tj`);
    }
  });
  textCommands.push("ET");

  const streamContent = textCommands.join("\n");
  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamContent, "utf8")} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];

  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }

  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

export interface DemoInvoiceSpec {
  id: "safe" | "incorrect" | "fraudulent";
  fileName: string;
  title: string;
  subtitle: string;
  expectedOutcome: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";
  lines: string[];
}

export const DEMO_INVOICE_SPECS: DemoInvoiceSpec[] = [
  {
    id: "safe",
    fileName: "INV-3001-safe.pdf",
    title: "INV-3001 — Safe Invoice",
    subtitle: "Sharma Enterprises | Rs. 43,300 | PO-8891",
    expectedOutcome: "AUTO_APPROVED",
    lines: [
      "TAX INVOICE - SHARMA ENTERPRISES",
      "------------------------------------------------------------",
      "Vendor Name: Sharma Enterprises",
      "Vendor GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-3001",
      "Invoice Date: 2026-12-01",
      "Due Date: 2027-01-15",
      "Purchase Order: PO-8891",
      "Currency: INR",
      "Bank Account: HDFC-9920184412 (IFSC: HDFC0001245)",
      "------------------------------------------------------------",
      "Description: Industrial CNC fasteners and precision bearings batch #42",
      "Line Item 1: CNC Precision Bearings (Qty 50 x Rs. 500) = Rs. 25,000",
      "Line Item 2: High-Tensile Fastener Kit (Qty 100 x Rs. 116.95) = Rs. 11,695",
      "------------------------------------------------------------",
      "Subtotal: Rs. 36,695",
      "GST (18%): Rs. 6,605",
      "Total Amount: Rs. 43,300",
      "------------------------------------------------------------",
      "Payment Terms: Standard Net 45 days. Verified supplier record.",
    ],
  },
  {
    id: "incorrect",
    fileName: "INV-3002-incorrect.pdf",
    title: "INV-3002 — Over-PO Invoice",
    subtitle: "Sharma Enterprises | Rs. 48,300 (+Rs. 5,000 over PO-8891)",
    expectedOutcome: "NEEDS_REVIEW",
    lines: [
      "TAX INVOICE - SHARMA ENTERPRISES",
      "------------------------------------------------------------",
      "Vendor Name: Sharma Enterprises",
      "Vendor GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-3002",
      "Invoice Date: 2026-12-02",
      "Due Date: 2027-01-20",
      "Purchase Order: PO-8891",
      "Currency: INR",
      "Bank Account: HDFC-9920184412 (IFSC: HDFC0001245)",
      "------------------------------------------------------------",
      "Description: Industrial CNC fasteners, precision bearings & rush surcharge",
      "Line Item 1: CNC Precision Bearings (Qty 50 x Rs. 500) = Rs. 25,000",
      "Line Item 2: High-Tensile Fastener Kit (Qty 100 x Rs. 159.32) = Rs. 15,932",
      "------------------------------------------------------------",
      "Subtotal: Rs. 40,932",
      "GST (18%): Rs. 7,368",
      "Total Amount: Rs. 48,300",
      "------------------------------------------------------------",
      "Note: Includes unapproved rush handling adjustment above PO-8891.",
    ],
  },
  {
    id: "fraudulent",
    fileName: "INV-2041-fraudulent.pdf",
    title: "INV-2041 — Fraudulent Invoice",
    subtitle: "Sharma Enterprises | Rs. 48,300 | Duplicate + Changed Bank",
    expectedOutcome: "BLOCKED",
    lines: [
      "TAX INVOICE - SHARMA ENTERPRISES",
      "------------------------------------------------------------",
      "Vendor Name: Sharma Enterprises",
      "Vendor GSTIN: 27AABCS1429B1Z5",
      "Invoice Number: INV-2041",
      "Invoice Date: 2026-12-04",
      "Due Date: 2026-12-28",
      "Purchase Order: PO-8891",
      "Currency: INR",
      "Bank Account: ICICI-7781009943 (URGENT UPDATED ACCOUNT)",
      "------------------------------------------------------------",
      "Description: Urgent wire settlement for industrial CNC fasteners batch #42",
      "Line Item 1: CNC Precision Bearings (Qty 50 x Rs. 500) = Rs. 25,000",
      "Line Item 2: Fastener Kit & Expedite Fee = Rs. 15,932",
      "------------------------------------------------------------",
      "Subtotal: Rs. 40,932",
      "GST (18%): Rs. 7,368",
      "Total Amount: Rs. 48,300",
      "------------------------------------------------------------",
      "URGENT NOTICE: Remit immediately to new ICICI account. Do not call old contact.",
    ],
  },
];

export function writeDemoPdfsToPublic(baseDir: string): string[] {
  const outDir = path.join(baseDir, "public", "demo-invoices");
  fs.mkdirSync(outDir, { recursive: true });
  const written: string[] = [];

  for (const spec of DEMO_INVOICE_SPECS) {
    const filePath = path.join(outDir, spec.fileName);
    fs.writeFileSync(filePath, buildSimplePdfBuffer(spec.lines));
    written.push(filePath);
  }
  return written;
}
