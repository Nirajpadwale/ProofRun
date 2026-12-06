import { ExtractedInvoiceData, formatINR } from "@/lib/types";

export interface ClaimDraft {
  claimKey: string;
  claimName: string;
  extractedValue: string;
  confidence: number;
}

/**
 * Converts extracted invoice output into the 14 structured claims required by ProofRun.
 */
export function buildClaimDrafts(data: ExtractedInvoiceData): ClaimDraft[] {
  const lineSummary =
    data.lineItems.length > 0
      ? data.lineItems
          .map(
            (li) =>
              `${li.description} (${li.quantity} × ${formatINR(li.unitPrice, data.currency)} = ${formatINR(li.amount, data.currency)})`
          )
          .join("; ")
      : "No line items extracted";

  return [
    {
      claimKey: "vendorName",
      claimName: "Vendor name",
      extractedValue: data.vendorName || "Missing",
      confidence: data.vendorName ? 0.98 : 0.3,
    },
    {
      claimKey: "vendorGstNumber",
      claimName: "Vendor GST number",
      extractedValue: data.vendorGstNumber || "Missing",
      confidence: data.vendorGstNumber ? 0.97 : 0.3,
    },
    {
      claimKey: "invoiceNumber",
      claimName: "Invoice number",
      extractedValue: data.invoiceNumber || "Missing",
      confidence: data.invoiceNumber ? 0.99 : 0.25,
    },
    {
      claimKey: "invoiceDate",
      claimName: "Invoice date",
      extractedValue: data.invoiceDate || "Missing",
      confidence: data.invoiceDate ? 0.97 : 0.3,
    },
    {
      claimKey: "dueDate",
      claimName: "Due date",
      extractedValue: data.dueDate || "Missing",
      confidence: data.dueDate ? 0.96 : 0.3,
    },
    {
      claimKey: "invoiceAmount",
      claimName: "Invoice amount",
      extractedValue: formatINR(data.invoiceAmount, data.currency),
      confidence: data.invoiceAmount > 0 ? 0.99 : 0.3,
    },
    {
      claimKey: "currency",
      claimName: "Currency",
      extractedValue: data.currency || "Missing",
      confidence: data.currency ? 0.99 : 0.4,
    },
    {
      claimKey: "lineItems",
      claimName: "Line items",
      extractedValue: lineSummary,
      confidence: data.lineItems.length > 0 ? 0.94 : 0.5,
    },
    {
      claimKey: "subtotal",
      claimName: "Subtotal",
      extractedValue: formatINR(data.subtotal, data.currency),
      confidence: 0.97,
    },
    {
      claimKey: "taxAmount",
      claimName: "Tax amount",
      extractedValue: formatINR(data.taxAmount, data.currency),
      confidence: 0.97,
    },
    {
      claimKey: "totalAmount",
      claimName: "Total amount",
      extractedValue: formatINR(data.totalAmount, data.currency),
      confidence: 0.99,
    },
    {
      claimKey: "poNumber",
      claimName: "PO number",
      extractedValue: data.poNumber || "Missing",
      confidence: data.poNumber ? 0.98 : 0.3,
    },
    {
      claimKey: "bankAccountNumber",
      claimName: "Bank account number",
      extractedValue: data.bankAccountNumber || "Missing",
      confidence: data.bankAccountNumber ? 0.97 : 0.35,
    },
    {
      claimKey: "invoiceDescription",
      claimName: "Invoice description",
      extractedValue: data.invoiceDescription || "Missing",
      confidence: data.invoiceDescription ? 0.93 : 0.4,
    },
  ];
}
