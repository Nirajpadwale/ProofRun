import { Policy } from "@prisma/client";
import { clampRiskScore, deriveRiskLevel } from "@/lib/shared/risk";
import { InvoiceStatus, RiskBreakdownItem, RiskLevel } from "@/lib/types";
import { ValidationOutput } from "@/lib/services/validator";

export interface RiskScoringResult {
  score: number;
  level: RiskLevel;
  routingDecision: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";
  invoiceStatus: InvoiceStatus;
  breakdown: RiskBreakdownItem[];
}

/**
 * Scores an invoice on a 0..100 scale and determines whether to auto-approve,
 * hold for human review, or hard-block based on validation flags and policy limits.
 */
export function calculateRiskAndRoute(params: {
  totalAmount: number;
  validation: ValidationOutput;
  policy: Policy;
}): RiskScoringResult {
  const { totalAmount, validation, policy } = params;
  const { flags, aiVerification } = validation;
  const breakdown: RiskBreakdownItem[] = [];
  let score = 0;

  if (flags.missingMandatoryCount > 0) {
    const pts = 20 * flags.missingMandatoryCount;
    score += pts;
    breakdown.push({
      factor: "Failed mandatory-field check",
      points: pts,
      reason: `${flags.missingMandatoryCount} mandatory field(s) missing (+20 each).`,
    });
  }

  if (flags.amountMismatch) {
    score += 25;
    breakdown.push({
      factor: "Invoice amount mismatch",
      points: 25,
      reason: "Invoice total exceeds PO amount or fails subtotal + tax math.",
    });
  }

  if (flags.duplicateDetected) {
    score += 40;
    breakdown.push({
      factor: "Duplicate invoice detected",
      points: 40,
      reason: "Invoice number already exists in invoice history.",
    });
  }

  if (flags.changedBankAccount) {
    score += 45;
    breakdown.push({
      factor: "Changed vendor bank account",
      points: 45,
      reason: "Extracted bank account differs from verified vendor master.",
    });
  }

  if (flags.invalidGst) {
    score += 15;
    breakdown.push({
      factor: "Invalid GST check",
      points: 15,
      reason: "GSTIN format, master match, or GST slab calculation failed.",
    });
  }

  if (aiVerification.uncertaintyFlag || aiVerification.suspiciousWordingDetected) {
    score += 10;
    breakdown.push({
      factor: "AI verification uncertainty",
      points: 10,
      reason: aiVerification.suspiciousWordingDetected
        ? "Suspicious payment wording detected in invoice text."
        : "Semantic alignment or description variance flagged.",
    });
  }

  if (totalAmount > policy.maxAutoApprovalAmount) {
    score += 10;
    breakdown.push({
      factor: "Above auto-approval limit",
      points: 10,
      reason: `Amount exceeds auto-approval limit of ₹${policy.maxAutoApprovalAmount.toLocaleString("en-IN")}.`,
    });
  }

  score = clampRiskScore(score);
  const level = deriveRiskLevel(score);

  let routingDecision: "AUTO_APPROVED" | "NEEDS_REVIEW" | "BLOCKED";

  // Hard block rules per specification
  if (flags.duplicateDetected || flags.changedBankAccount || score >= 86) {
    routingDecision = "BLOCKED";
  } else if (score >= 31 || flags.anyFailed || totalAmount > policy.humanApprovalThreshold) {
    routingDecision = "NEEDS_REVIEW";
  } else {
    routingDecision = "AUTO_APPROVED";
  }

  return {
    score,
    level,
    routingDecision,
    invoiceStatus: routingDecision,
    breakdown,
  };
}
