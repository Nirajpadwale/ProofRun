import { clampRiskScore, deriveRiskLevel } from "@/lib/shared/risk";
import { RiskBreakdownItem, RiskLevel } from "@/lib/types";
import { CrmValidationSummary } from "@/lib/services/crm-validator";

export interface CrmRiskAssessmentResult {
  score: number;
  level: RiskLevel;
  breakdown: RiskBreakdownItem[];
  routingDecision: "APPLIED" | "NEEDS_REVIEW" | "BLOCKED";
  summary: string;
}

/**
 * Scores a proposed CRM update (0..100) and determines whether it can auto-apply,
 * needs sales-manager review, or must be blocked.
 */
export function calculateCrmRiskAndRoute(
  validation: CrmValidationSummary
): CrmRiskAssessmentResult {
  const breakdown: RiskBreakdownItem[] = [];
  const addFactor = (factor: string, points: number, reason: string) => {
    breakdown.push({ factor, points, reason });
  };

  const byCode = new Map(validation.results.map((r) => [r.ruleCode, r]));

  if (validation.hasValueChangeAboveThreshold) {
    addFactor(
      "Unsupported Deal-Value Change",
      25,
      byCode.get("DEAL_VALUE_CHANGE_VALIDATION")?.explanation ||
        "Proposed deal-value change exceeds configured percentage threshold."
    );
  }

  const stageRes = byCode.get("STAGE_TRANSITION_VALIDATION");
  const wonRes = byCode.get("WON_DEAL_VALIDATION");
  const stageInvalidRes = byCode.get("DEAL_STAGE_VALIDATION");
  if (
    stageRes?.status === "FAILED" ||
    stageInvalidRes?.status === "FAILED" ||
    wonRes?.status === "FAILED" ||
    (stageRes?.status === "NEEDS_REVIEW" && stageRes.explanation.includes("Backward"))
  ) {
    addFactor(
      "Invalid or Unapproved Stage Transition",
      20,
      wonRes?.status === "FAILED"
        ? wonRes.explanation
        : stageRes?.explanation || "Invalid CRM stage transition."
    );
  }

  if (validation.hasDuplicateRisk) {
    addFactor(
      "Duplicate Contact or Deal Detected",
      20,
      (byCode.get("DUPLICATE_CONTACT_DETECTION")?.status !== "PASSED"
        ? byCode.get("DUPLICATE_CONTACT_DETECTION")?.explanation
        : byCode.get("DUPLICATE_DEAL_DETECTION")?.explanation) ||
        "Duplicate contact or deal detected in CRM."
    );
  }

  if (byCode.get("DEAL_OWNER_VALIDATION")?.status === "FAILED") {
    addFactor(
      "Invalid or Inactive Deal Owner",
      15,
      byCode.get("DEAL_OWNER_VALIDATION")!.explanation
    );
  }

  if (byCode.get("CLOSE_DATE_VALIDATION")?.status === "FAILED") {
    addFactor(
      "Past Expected Close Date",
      15,
      byCode.get("CLOSE_DATE_VALIDATION")!.explanation
    );
  }

  if (validation.isHighValueDeal) {
    addFactor(
      "High-Value Deal Update (>₹5,00,000)",
      15,
      "Deal exceeds configured Sales Manager threshold."
    );
  }

  if (validation.hasMissingMandatoryFields) {
    addFactor(
      "Missing Mandatory Fields",
      10,
      byCode.get("LOST_DEAL_VALIDATION")?.status === "FAILED"
        ? byCode.get("LOST_DEAL_VALIDATION")!.explanation
        : "Required target deal/contact or closure details are missing."
    );
  }

  if (validation.confidence < 0.8) {
    addFactor(
      "AI Extraction Uncertainty",
      10,
      "Low AI extraction confidence requires human review."
    );
  }

  if (validation.affectsForecasting) {
    addFactor(
      "Forecast-Impacting Change",
      10,
      "Update alters deal stage, close date, ownership, or revenue valuation."
    );
  }

  if (byCode.get("DELETE_PROTECTION")?.status === "FAILED") {
    addFactor(
      "Prohibited Record Delete Request",
      60,
      byCode.get("DELETE_PROTECTION")!.explanation
    );
  }

  const score = clampRiskScore(breakdown.reduce((sum, item) => sum + item.points, 0));
  let level = deriveRiskLevel(score);

  const hasNonPassMandatoryCheck = validation.results.some((r) => r.status !== "PASSED");

  let routingDecision: "APPLIED" | "NEEDS_REVIEW" | "BLOCKED" = "NEEDS_REVIEW";

  if (validation.hasBlockedViolation || score >= 86) {
    routingDecision = "BLOCKED";
    if (level === "LOW" || level === "MEDIUM") level = "HIGH";
  } else if (
    validation.hasDuplicateRisk ||
    validation.hasValueChangeAboveThreshold ||
    score > 30 ||
    hasNonPassMandatoryCheck
  ) {
    routingDecision = "NEEDS_REVIEW";
  } else {
    routingDecision = "APPLIED";
  }

  const summary =
    routingDecision === "APPLIED"
      ? `Low risk (${score}/100). All 14 CRM policy checks passed; update auto-approved and applied to CRM.`
      : routingDecision === "BLOCKED"
        ? `Blocked (${score}/100, ${level}). Policy guard prevented unsafe CRM mutation: ${
            validation.issuesFound.join("; ") || "critical violation"
          }.`
        : `Needs human review (${score}/100, ${level}). Held before changing CRM revenue records: ${
            validation.issuesFound.join("; ") || "requires manager sign-off"
          }.`;

  return {
    score,
    level,
    breakdown,
    routingDecision,
    summary,
  };
}
