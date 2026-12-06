import { ExtractedRefundData, formatINR } from "@/lib/types";

export interface RefundClaimDraft {
  claimKey: string;
  claimName: string;
  extractedValue: string;
  confidence: number;
}

export function buildRefundClaimDrafts(data: ExtractedRefundData): RefundClaimDraft[] {
  return [
    {
      claimKey: "customerName",
      claimName: "Customer name",
      extractedValue: data.customerName || "Missing",
      confidence: data.customerName && data.customerName !== "Unknown Customer" ? 0.96 : 0.4,
    },
    {
      claimKey: "customerEmail",
      claimName: "Customer email",
      extractedValue: data.customerEmail || "Missing",
      confidence: data.customerEmail ? 0.98 : 0.35,
    },
    {
      claimKey: "orderId",
      claimName: "Order ID",
      extractedValue: data.orderId || "Missing",
      confidence: data.orderId ? 0.99 : 0.3,
    },
    {
      claimKey: "productName",
      claimName: "Product name",
      extractedValue: data.productName || "Unspecified",
      confidence: data.productName ? 0.92 : 0.45,
    },
    {
      claimKey: "productCategory",
      claimName: "Product category",
      extractedValue: data.productCategory || "General Merchandise",
      confidence: 0.94,
    },
    {
      claimKey: "purchaseDate",
      claimName: "Purchase date",
      extractedValue: data.purchaseDate || "Not stated",
      confidence: data.purchaseDate ? 0.94 : 0.6,
    },
    {
      claimKey: "deliveryDate",
      claimName: "Delivery date",
      extractedValue: data.deliveryDate || "Not stated",
      confidence: data.deliveryDate ? 0.94 : 0.6,
    },
    {
      claimKey: "refundReason",
      claimName: "Refund reason",
      extractedValue: data.refundReason || "Unclear",
      confidence: data.refundReason && !data.refundReason.includes("Unclear") ? 0.95 : 0.5,
    },
    {
      claimKey: "requestedAmount",
      claimName: "Refund amount",
      extractedValue: formatINR(data.requestedAmount, data.currency),
      confidence: data.requestedAmount > 0 ? 0.98 : 0.35,
    },
    {
      claimKey: "refundMethod",
      claimName: "Refund method",
      extractedValue: data.refundMethod || "Original Payment Method",
      confidence: 0.93,
    },
    {
      claimKey: "customerSentiment",
      claimName: "Customer sentiment",
      extractedValue: data.customerSentiment || "Neutral",
      confidence: 0.9,
    },
    {
      claimKey: "evidenceMentioned",
      claimName: "Evidence mentioned",
      extractedValue: data.evidenceMentioned || "None mentioned",
      confidence: 0.92,
    },
  ];
}
