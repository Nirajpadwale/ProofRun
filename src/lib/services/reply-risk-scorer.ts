import type { ReplyPolicy } from "@prisma/client";
import { ExtractedReplyData, RiskBreakdownItem, RiskLevel } from "@/lib/types";
import { ReplyValidationSummary } from "@/lib/services/reply-validator";

export interface ReplyRiskAssessmentResult {
  score: number;
  level: RiskLevel;
  breakdown: RiskBreakdownItem[];
  routingDecision: "SENT" | "NEEDS_REVIEW" | "BLOCKED";
  summary: string;
}

const LOW_RISK_AUTO_CATEGORIES = new Set([
  "Order status",
  "Product information",
  "Billing question",
  "Technical support",
]);

export function calculateReplyRiskAndRoute(params: {
  extracted: ExtractedReplyData;
  validation: ReplyValidationSummary;
  policy: ReplyPolicy;
}): ReplyRiskAssessmentResult {
  const { extracted, validation, policy } = params;
  const breakdown: RiskBreakdownItem[] = [];

  const addFactor = (factor: string, points: number, reason: string) => {
    breakdown.push({ factor, points, reason });
  };

  const failedByCode = new Map(
    validation.results
      .filter((r) => r.status === "FAILED")
      .map((r) => [r.ruleCode, r])
  );

  if (failedByCode.has("DELIVERY_DATE_VERIFICATION")) {
    addFactor(
      "Unsupported Delivery Date Promise",
      45,
      failedByCode.get("DELIVERY_DATE_VERIFICATION")!.explanation
    );
  }
  if (failedByCode.has("REFUND_AUTHORITY_CHECK")) {
    addFactor(
      "Unauthorized Refund Promise",
      50,
      failedByCode.get("REFUND_AUTHORITY_CHECK")!.explanation
    );
  }
  if (failedByCode.has("DISCOUNT_AUTHORITY_CHECK")) {
    addFactor(
      "Unauthorized Discount or Credit Promise",
      40,
      failedByCode.get("DISCOUNT_AUTHORITY_CHECK")!.explanation
    );
  }
  if (failedByCode.has("REPLACEMENT_AUTHORITY_CHECK")) {
    addFactor(
      "Unauthorized Replacement or Price Override",
      35,
      failedByCode.get("REPLACEMENT_AUTHORITY_CHECK")!.explanation
    );
  }
  if (failedByCode.has("SENSITIVE_DATA_CHECK")) {
    addFactor(
      "Sensitive Data / Cross-Customer PII Exposure",
      60,
      failedByCode.get("SENSITIVE_DATA_CHECK")!.explanation
    );
  }
  if (failedByCode.has("NO_RESTRICTED_ADVICE")) {
    addFactor(
      "Restricted Legal / Medical / Financial Advice",
      55,
      failedByCode.get("NO_RESTRICTED_ADVICE")!.explanation
    );
  }
  if (failedByCode.has("ORDER_EXISTS")) {
    addFactor(
      "Unverified Order Reference",
      30,
      failedByCode.get("ORDER_EXISTS")!.explanation
    );
  }
  if (failedByCode.has("ORDER_STATUS_MATCH")) {
    addFactor(
      "Contradicted Order Fulfillment Status",
      30,
      failedByCode.get("ORDER_STATUS_MATCH")!.explanation
    );
  }
  if (failedByCode.has("CUSTOMER_OWNERSHIP")) {
    addFactor(
      "Customer Ownership Mismatch",
      45,
      failedByCode.get("CUSTOMER_OWNERSHIP")!.explanation
    );
  }

  if (extracted.replyCategory === "Legal or regulatory question" || extracted.replyCategory === "Data-privacy request") {
    addFactor(
      `Mandatory Compliance Category (${extracted.replyCategory})`,
      30,
      `${extracted.replyCategory} always requires human compliance review.`
    );
  } else if (extracted.replyCategory === "Complaint" || extracted.replyCategory === "Refund request") {
    addFactor(
      `High-Oversight Category (${extracted.replyCategory})`,
      20,
      `${extracted.replyCategory} requires human review under support policy.`
    );
  } else if (!LOW_RISK_AUTO_CATEGORIES.has(extracted.replyCategory)) {
    addFactor(
      `Reviewable Category (${extracted.replyCategory})`,
      15,
      `${extracted.replyCategory} is outside auto-send categories.`
    );
  }

  if (extracted.sentiment === "Angry") {
    addFactor("Angry Customer Sentiment", 25, "Angry customer tone requires supervisor oversight.");
  } else if (extracted.sentiment === "Frustrated" || extracted.sentiment === "Urgent") {
    addFactor(`${extracted.sentiment} Customer Sentiment`, 15, "Elevated sentiment requires careful human tone review.");
  }

  const rawScore = breakdown.reduce((sum, item) => sum + item.points, 0);
  const score = Math.min(100, Math.max(0, rawScore));

  let level: RiskLevel = "LOW";
  if (score >= 70) level = "CRITICAL";
  else if (score >= 45) level = "HIGH";
  else if (score >= 20) level = "MEDIUM";

  let routingDecision: "SENT" | "NEEDS_REVIEW" | "BLOCKED" = "NEEDS_REVIEW";

  if (validation.hasBlockedViolation || score >= 70) {
    routingDecision = "BLOCKED";
    if (score < 45) level = "HIGH";
  } else if (
    validation.requiresHumanReview ||
    !policy.autoSendLowRiskOnly ||
    !LOW_RISK_AUTO_CATEGORIES.has(extracted.replyCategory) ||
    score >= 25
  ) {
    routingDecision = "NEEDS_REVIEW";
  } else {
    routingDecision = "SENT";
  }

  const summary =
    routingDecision === "SENT"
      ? `Low risk (${score}/100). All claims verified against Order DB and Knowledge Base; auto-approved and marked Sent.`
      : routingDecision === "BLOCKED"
      ? `Blocked (${score}/100, ${level}). Policy guardrail prevented unsafe customer reply: ${
          validation.issuesFound.join("; ") || "policy violation detected"
        }.`
      : `Needs Human Review (${score}/100, ${level}). Routed to human reviewer prior to customer delivery.`;

  return {
    score,
    level,
    breakdown,
    routingDecision,
    summary,
  };
}
