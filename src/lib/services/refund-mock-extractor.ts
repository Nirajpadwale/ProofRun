import { ALLOWED_REFUND_REASONS, ExtractedRefundData } from "@/lib/types";

export interface RefundExtractInput {
  customerMessage: string;
  customerNameOverride?: string;
  customerEmailOverride?: string;
  orderIdOverride?: string;
  requestedAmountOverride?: number;
  deliveryDateOverride?: string;
  proofFileName?: string;
  proofDocumentText?: string;
}

export function inferProductCategory(text: string): string {
  const lower = text.toLowerCase();
  if (
    /(t-shirt|tshirt|shirt|jeans|jacket|hoodie|apparel|dress|kurta|trouser|cloth)/.test(lower)
  ) {
    return "Apparel";
  }
  if (/(shoe|sneaker|boot|sandal|footwear)/.test(lower)) {
    return "Footwear";
  }
  if (/(earbud|headphone|speaker|mic|microphone|audio|soundbar)/.test(lower)) {
    return "Audio Electronics";
  }
  if (/(smartwatch|watch|fitness band|wearable)/.test(lower)) {
    return "Wearables";
  }
  if (/(keyboard|mouse|dock|hub|monitor|laptop|cable|charger|adapter)/.test(lower)) {
    return "Peripherals & Electronics";
  }
  if (/(purifier|filter|kettle|grinder|appliance|mixer|vacuum)/.test(lower)) {
    return "Home & Kitchen Appliances";
  }
  if (/(license|software|subscription|digital|ebook|key|course)/.test(lower)) {
    return "Digital Software";
  }
  return "General Merchandise";
}

function parseAmount(text: string): number {
  const patterns = [
    /(?:refund(?:\s*amount)?|requested(?:\s*amount)?|requesting(?:\s*a)?(?:\s*partial)?\s*refund\s*of|amount)\s*(?:of|:)?\s*(?:Rs\.?|INR|₹)\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
    /(?:Rs\.?|INR|₹)\s*([\d,]+\.\d{1,2}|\d[\d,]*)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m?.[1]) {
      const n = Number.parseFloat(m[1].replace(/,/g, ""));
      if (Number.isFinite(n)) return n;
    }
  }
  return 0;
}

function detectRefundReason(text: string): string {
  for (const reason of ALLOWED_REFUND_REASONS) {
    if (text.toLowerCase().includes(reason.toLowerCase())) {
      return reason;
    }
  }
  const lower = text.toLowerCase();
  if (
    /cracked|broken|damaged|shattered|torn|dented|hole|holes|stain|dirt|stich|stitch/.test(
      lower
    )
  ) {
    return "Damaged product";
  }
  if (/wrong\s+item|different\s+item|incorrect\s+product|wrong\s+size/.test(lower)) {
    return "Wrong item delivered";
  }
  if (/not\s+received|never\s+arrived|didn't\s+arrive|missing\s+package/.test(lower)) {
    return "Item not received";
  }
  if (/duplicate\s+charge|charged\s+twice|double\s+charge/.test(lower)) {
    return "Duplicate charge";
  }
  if (/changed\s+(?:my\s+)?mind|no\s+longer\s+need|don't\s+want/.test(lower)) {
    return "Customer changed mind";
  }
  if (/quality|defective|malfunction|disconnecting|loose|faulty/.test(lower)) {
    return "Product quality issue";
  }
  if (/late\s+delivery|delayed|arrived\s+late/.test(lower)) {
    return "Late delivery";
  }
  return "Unclear / Unspecified";
}

function detectRefundMethod(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes("credit card")) return "Credit Card";
  if (lower.includes("debit card")) return "Debit Card";
  if (lower.includes("upi")) return "UPI";
  if (lower.includes("net banking") || lower.includes("netbanking")) return "Net Banking";
  if (lower.includes("wallet")) return "Wallet";
  if (lower.includes("bank transfer")) return "Bank Transfer";
  return "";
}

function detectSentiment(text: string): string {
  const lower = text.toLowerCase();
  if (/immediately|unacceptable|frustrated|angry|ridiculous|scam/.test(lower)) {
    return "Urgent / Frustrated";
  }
  if (/please|thank|kindly|hope/.test(lower)) {
    return "Polite";
  }
  return "Neutral";
}

function detectEvidenceMentioned(text: string, proofFileName?: string): string {
  if (proofFileName) {
    return `Proof attachment uploaded (${proofFileName})`;
  }
  const lower = text.toLowerCase();
  if (/don't have (?:a )?photo|do not have (?:a )?photo|no photo|without photo/.test(lower)) {
    return "None provided (customer stated no photo available)";
  }
  if (/photo.*attached|attached.*photo|screenshot.*attached|image.*attached/.test(lower)) {
    return "Photo / screenshot referenced";
  }
  if (/delivery confirmation|pod|tracking/.test(lower)) {
    return "Delivery confirmation referenced";
  }
  return "None mentioned";
}

export function mockExtractRefund(params: RefundExtractInput): ExtractedRefundData {
  const {
    customerMessage,
    customerNameOverride,
    customerEmailOverride,
    orderIdOverride,
    requestedAmountOverride,
    deliveryDateOverride,
    proofFileName,
    proofDocumentText,
  } = params;

  const combinedText = [customerMessage, proofDocumentText || ""].filter(Boolean).join("\n");

  const emailMatch = combinedText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);

  const orderMatch = combinedText.match(/\b(ORD-[0-9]{3,6})\b/i);
  const orderId = (orderIdOverride?.trim() || orderMatch?.[1] || "").toUpperCase();

  const namePatterns = [
    /(?:My name is|I am|This is)\s+([A-Za-z]+(?:\s+[A-Za-z]+){0,2})/i,
    /([A-Z][a-z]+\s+[A-Z][a-z]+)\s+here\b/,
    /Customer\s*:\s*([A-Za-z]+(?:\s+[A-Za-z]+){0,2})/i,
    /^([A-Z][a-z]+\s+[A-Z][a-z]+)\s*\(/m,
  ];
  let customerName = "";
  for (const p of namePatterns) {
    const m = combinedText.match(p);
    if (m?.[1]) {
      customerName = m[1].trim();
      break;
    }
  }

  const purchaseMatch = combinedText.match(
    /(?:purchased|ordered(?:\s+on)?)\s*(?:on\s*)?(\d{4}-\d{2}-\d{2})/i
  );
  const deliveryMatch = combinedText.match(/delivered(?:\s+on)?\s*(\d{4}-\d{2}-\d{2})/i);

  const productPatterns = [
    /ordered\s+(?:a\s+|the\s+)?([A-Za-z0-9\s\-]+?)\s+(?:under|for|on)\s+Order/i,
    /purchased\s+(?:a\s+|the\s+)?([A-Za-z0-9\s\-]{3,40}?)(?:\s+it\s+|\s+which\s+|\s+from\s+|,|\.|\n|$)/i,
    /Order\s+ID\s+ORD-\d+\s*(?:\(|for\s+(?:the\s+)?)([A-Za-z0-9\s\-]+?)(?:,|\s*\(|\s+purchased)/i,
    /for\s+(?:the\s+)?([A-Za-z0-9\s\-]+?)\s+ORD-\d+/i,
  ];
  let productName = "";
  for (const p of productPatterns) {
    const m = combinedText.match(p);
    if (m?.[1]) {
      productName = m[1].trim();
      break;
    }
  }

  const resolvedProduct = productName || "Unspecified Product";
  const resolvedCategory = inferProductCategory(
    `${resolvedProduct} ${combinedText} ${proofFileName || ""}`
  );

  return {
    customerName: customerNameOverride?.trim() || customerName || "Unknown Customer",
    customerEmail: customerEmailOverride?.trim() || emailMatch?.[0] || "",
    orderId,
    productName: resolvedProduct,
    productCategory: resolvedCategory,
    purchaseDate: purchaseMatch?.[1] || "",
    deliveryDate: deliveryDateOverride?.trim() || deliveryMatch?.[1] || "",
    refundReason: detectRefundReason(combinedText),
    requestedAmount:
      typeof requestedAmountOverride === "number" && requestedAmountOverride > 0
        ? requestedAmountOverride
        : parseAmount(combinedText),
    currency: "INR",
    refundMethod: detectRefundMethod(combinedText) || "Original Payment Method",
    customerSentiment: detectSentiment(combinedText),
    evidenceMentioned: detectEvidenceMentioned(combinedText, proofFileName),
  };
}
