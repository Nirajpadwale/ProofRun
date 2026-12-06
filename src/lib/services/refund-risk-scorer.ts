import { RefundPolicy } from "@prisma/client";
import { clampRiskScore, deriveRiskLevel } from "@/lib/shared/risk";
import { RefundStatus, RiskBreakdownItem, RiskLevel } from "@/lib/types";
import { RefundValidationOutput } from "@/lib/services/refund-validator";

export interface RefundRiskScoringResult {
  score: number;
  level: RiskLevel;
  routingDecision: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";
  refundStatus: RefundStatus;
  breakdown: RiskBreakdownItem[];
}

/**
 * Scores a customer refund request (0..100) and determines auto-approval,
 * human review, or policy block routing.
 */
export function calculateRefundRiskAndRoute(params: {
  requestedAmount: number;
  validation: RefundValidationOutput;
  policy: RefundPolicy;
}): RefundRiskScoringResult {
  const { requestedAmount, validation, policy } = params;
  const { flags, aiVerification } = validation;
  const breakdown: RiskBreakdownItem[] = [];
  let score = 0;

  if (flags.outsideWindow) {
    score += 30;
    breakdown.push({
      factor: "Outside return window",
      points: 30,
      reason: `Delivery exceeds ${policy.refundWindowDays}-day refund window.`,
    });
  }

  if (flags.duplicateDetected) {
    score += 40;
    breakdown.push({
      factor: "Duplicate refund detected",
      points: 40,
      reason: "Order already has an approved or processed refund in history.",
    });
  }

  if (flags.exceedsOrderAmount) {
    score += 25;
    breakdown.push({
      factor: "Requested refund exceeds order amount",
      points: 25,
      reason: "Requested amount is invalid or exceeds original order total.",
    });
  }

  if (flags.aboveAutoApproveLimit) {
    score += 20;
    breakdown.push({
      factor: "Above auto-approval threshold",
      points: 20,
      reason: `Requested ₹${requestedAmount.toLocaleString("en-IN")} exceeds ₹${policy.maxAutoApproveAmount.toLocaleString("en-IN")} auto-approval limit.`,
    });
  }

  if (flags.missingEvidence) {
    score += 15;
    breakdown.push({
      factor: "Missing required proof",
      points: 15,
      reason: "Damaged/wrong item claim submitted without photo or delivery proof.",
    });
  }

  if (flags.unclearReason) {
    score += 10;
    breakdown.push({
      factor: "Unclear refund reason",
      points: 10,
      reason: "Refund reason does not match approved reason taxonomy.",
    });
  }

  if (
    aiVerification.confidence < 0.75 ||
    aiVerification.contradictionsDetected ||
    aiVerification.suspiciousOrFraudulent
  ) {
    score += 10;
    breakdown.push({
      factor: "AI verification risk / low confidence",
      points: 10,
      reason: aiVerification.suspiciousOrFraudulent
        ? "Contradictory or suspicious duplicate refund behavior flagged."
        : "Semantic verification flagged low confidence.",
    });
  }

  if (flags.multiplePreviousRefunds) {
    score += 15;
    breakdown.push({
      factor: "Multiple previous refunds",
      points: 15,
      reason: "Customer account has multiple prior refund requests on record.",
    });
  }

  if (flags.digitalBlocked) {
    score += 35;
    breakdown.push({
      factor: "Non-refundable digital product",
      points: 35,
      reason: "Digital license/product refunds are blocked by policy.",
    });
  }

  score = clampRiskScore(score);
  const level = deriveRiskLevel(score);

  let routingDecision: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";

  if (
    (flags.duplicateDetected && policy.blockDuplicateRefunds) ||
    flags.duplicateDetected ||
    score >= 86 ||
    flags.digitalBlocked ||
    (flags.outsideWindow && policy.blockOutsideWindow)
  ) {
    routingDecision = "BLOCKED";
  } else if (
    score >= 31 ||
    flags.aboveManagerLimit ||
    flags.aboveAutoApproveLimit ||
    flags.anyFailed
  ) {
    routingDecision = "NEEDS_REVIEW";
  } else {
    routingDecision = "AUTO_APPROVED";
  }

  return {
    score,
    level,
    routingDecision,
    refundStatus: routingDecision,
    breakdown,
  };
}
