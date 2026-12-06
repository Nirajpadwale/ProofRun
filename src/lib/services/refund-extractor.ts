import { callStructuredJsonLLM, LLMMode } from "@/lib/llm";
import { extractedRefundSchema } from "@/lib/schemas";
import { ExtractedRefundData } from "@/lib/types";
import {
  inferProductCategory,
  mockExtractRefund,
  RefundExtractInput,
} from "@/lib/services/refund-mock-extractor";

export interface RefundExtractionOutput {
  data: ExtractedRefundData;
  extractorMode: LLMMode | "MOCK";
}

const REFUND_SYSTEM_PROMPT = `You are a precision customer support refund extraction engine.
Extract the customer's refund request into a single JSON object with these exact keys:
- customerName (string)
- customerEmail (string)
- orderId (string, e.g. "ORD-1001", else "")
- productName (string)
- productCategory (one of: "Apparel", "Footwear", "Audio Electronics", "Wearables", "Peripherals & Electronics", "Home & Kitchen Appliances", "Digital Software", or "General Merchandise")
- purchaseDate (YYYY-MM-DD or "")
- deliveryDate (YYYY-MM-DD or "")
- refundReason (one of: "Damaged product", "Wrong item delivered", "Item not received", "Duplicate charge", "Customer changed mind", "Product quality issue", "Late delivery", or "Unclear / Unspecified")
- requestedAmount (number)
- currency (3-letter code e.g. "INR")
- refundMethod (string, e.g. "UPI", "Credit Card", "Debit Card", or "Original Payment Method")
- customerSentiment (string, e.g. "Polite", "Neutral", "Urgent / Frustrated")
- evidenceMentioned (string, state clearly if photo/screenshot/proof is attached or if customer explicitly says they have no photo)
Return ONLY valid JSON without markdown fences.`;

export async function extractRefundWithAI(
  params: RefundExtractInput
): Promise<RefundExtractionOutput> {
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

  const promptText = [
    `Customer Support Message:\n${customerMessage}`,
    proofDocumentText ? `Uploaded Document Text:\n${proofDocumentText.slice(0, 6000)}` : "",
    `Manual Customer Name: ${customerNameOverride || "None"}`,
    `Manual Customer Email: ${customerEmailOverride || "None"}`,
    `Manual Order ID: ${orderIdOverride || "None"}`,
    `Manual Requested Amount: ${requestedAmountOverride || "None"}`,
    `Manual Delivery Date: ${deliveryDateOverride || "None"}`,
    `Uploaded Proof File: ${proofFileName || "None"}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const llmResult = await callStructuredJsonLLM({
    systemPrompt: REFUND_SYSTEM_PROMPT,
    userText: promptText,
    schema: extractedRefundSchema,
    temperature: 0,
  });

  if (llmResult) {
    const rawProduct = llmResult.data.productName.trim() || "Unspecified Product";
    const inferredCategory =
      llmResult.data.productCategory.trim() ||
      inferProductCategory(`${rawProduct} ${customerMessage} ${proofFileName || ""}`);

    return {
      data: {
        ...llmResult.data,
        customerName:
          customerNameOverride?.trim() ||
          llmResult.data.customerName.trim() ||
          "Unknown Customer",
        customerEmail:
          customerEmailOverride?.trim() || llmResult.data.customerEmail.trim(),
        orderId: (orderIdOverride?.trim() || llmResult.data.orderId).toUpperCase(),
        productName: rawProduct,
        productCategory: inferredCategory,
        deliveryDate:
          deliveryDateOverride?.trim() || llmResult.data.deliveryDate.trim(),
        requestedAmount:
          typeof requestedAmountOverride === "number" && requestedAmountOverride > 0
            ? requestedAmountOverride
            : llmResult.data.requestedAmount,
        refundReason: llmResult.data.refundReason.trim() || "Unclear / Unspecified",
        refundMethod:
          llmResult.data.refundMethod.trim() || "Original Payment Method",
        customerSentiment: llmResult.data.customerSentiment.trim() || "Neutral",
        evidenceMentioned: proofFileName
          ? `Proof attachment uploaded (${proofFileName})`
          : llmResult.data.evidenceMentioned.trim() || "None mentioned",
      },
      extractorMode: llmResult.mode,
    };
  }

  return {
    data: mockExtractRefund(params),
    extractorMode: "MOCK",
  };
}
