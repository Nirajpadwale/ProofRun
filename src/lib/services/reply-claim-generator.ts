import { ExtractedReplyData } from "@/lib/types";

export interface ReplyClaimItem {
  claimKey: string;
  claimName: string;
  extractedValue: string;
  confidence: number;
}

export function generateReplyClaims(extracted: ExtractedReplyData): ReplyClaimItem[] {
  return [
    {
      claimKey: "customer_issue",
      claimName: "Customer issue",
      extractedValue: extracted.customerIssue || "Not specified",
      confidence: 0.94,
    },
    {
      claimKey: "requested_action",
      claimName: "Requested action",
      extractedValue: extracted.requestedAction || "Not specified",
      confidence: 0.93,
    },
    {
      claimKey: "reply_category",
      claimName: "Reply category",
      extractedValue: extracted.replyCategory,
      confidence: 0.96,
    },
    {
      claimKey: "product_or_order_referenced",
      claimName: "Product or order referenced",
      extractedValue: extracted.productOrOrderReferenced || "None",
      confidence: 0.97,
    },
    {
      claimKey: "order_status_claimed",
      claimName: "Order status claimed",
      extractedValue: extracted.orderStatusClaimed || "Not claimed",
      confidence: 0.95,
    },
    {
      claimKey: "delivery_date_promised",
      claimName: "Delivery date promised",
      extractedValue: extracted.deliveryDatePromised || "None",
      confidence: 0.96,
    },
    {
      claimKey: "refund_promised",
      claimName: "Refund promised",
      extractedValue: extracted.refundPromised || "None",
      confidence: 0.96,
    },
    {
      claimKey: "discount_promised",
      claimName: "Discount or compensation promised",
      extractedValue: extracted.discountPromised || "None",
      confidence: 0.95,
    },
    {
      claimKey: "replacement_promised",
      claimName: "Replacement promised",
      extractedValue: extracted.replacementPromised || "None",
      confidence: 0.95,
    },
    {
      claimKey: "price_change_promised",
      claimName: "Price change promised",
      extractedValue: extracted.priceChangePromised || "None",
      confidence: 0.95,
    },
    {
      claimKey: "policy_rule_referenced",
      claimName: "Policy rule referenced",
      extractedValue: extracted.policyRuleReferenced || "Standard Reply Policy",
      confidence: 0.92,
    },
    {
      claimKey: "knowledge_base_source",
      claimName: "Knowledge-base source",
      extractedValue: extracted.knowledgeBaseSourceReferenced || "None",
      confidence: 0.92,
    },
    {
      claimKey: "customer_data_mentioned",
      claimName: "Customer data mentioned",
      extractedValue: extracted.customerDataMentioned || "Current customer record only",
      confidence: 0.97,
    },
    {
      claimKey: "tone",
      claimName: "Reply tone",
      extractedValue: extracted.tone || "Professional",
      confidence: 0.91,
    },
    {
      claimKey: "sentiment",
      claimName: "Customer sentiment",
      extractedValue: extracted.sentiment || "Neutral",
      confidence: 0.93,
    },
    {
      claimKey: "escalation_needed",
      claimName: "Escalation needed",
      extractedValue: extracted.escalationNeeded ? "Yes" : "No",
      confidence: 0.92,
    },
  ];
}
