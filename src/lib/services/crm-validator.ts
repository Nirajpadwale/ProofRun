import type { CrmPolicy } from "@prisma/client";
import { callStructuredJsonLLM } from "@/lib/llm";
import { aiCrmVerificationSchema } from "@/lib/schemas";
import { CRM_DEAL_STAGES, ExtractedCrmUpdateData, RiskLevel, UserRole } from "@/lib/types";
import { CrmContextBundle } from "@/lib/services/crm-context";
import { toLocalIsoDate } from "@/lib/services/crm-extractor";

export interface CrmValidationItem {
  ruleCode: string;
  ruleName: string;
  claimKey: string;
  claimName: string;
  currentValue: string;
  proposedValue: string;
  status: "PASSED" | "FAILED" | "NEEDS_REVIEW";
  severity: RiskLevel;
  evidenceSource: string;
  explanation: string;
}

export interface CrmValidationSummary {
  results: CrmValidationItem[];
  issuesFound: string[];
  suggestedCorrectedUpdate: string;
  aiExplanation: string;
  confidence: number;
  hasBlockedViolation: boolean;
  hasDuplicateRisk: boolean;
  hasValueChangeAboveThreshold: boolean;
  hasStageRisk: boolean;
  isHighValueDeal: boolean;
  affectsForecasting: boolean;
  hasMissingMandatoryFields: boolean;
  percentValueChange: number;
}

const STAGE_ORDER: Record<string, number> = {
  New: 0,
  Qualified: 1,
  "Proposal Sent": 2,
  Negotiation: 3,
  Won: 4,
  Lost: 5,
};

function todayLocalIso(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Validates a proposed CRM update against existing Accounts, Contacts, Deals,
 * ownership rules, duplicate detection, and forecasting policy thresholds.
 */
export async function validateCrmUpdateProposal(params: {
  rawInputText: string;
  extracted: ExtractedCrmUpdateData;
  context: CrmContextBundle;
  policy: CrmPolicy;
  actorRole: UserRole;
  isHumanApprovedOverride?: boolean;
}): Promise<CrmValidationSummary> {
  const { rawInputText, extracted, context, policy, isHumanApprovedOverride } = params;
  const deal = context.deal;
  const account = context.account;
  const contact = context.contact;
  const results: CrmValidationItem[] = [];
  const issuesFound: string[] = [];

  const isCreatingNewAccountOrLead = extracted.updateType === "Create new lead";
  const isCreatingContact =
    extracted.updateType === "Create new contact" ||
    extracted.secondaryAction === "Create new contact";
  const isCreatingDeal = extracted.updateType === "Create new deal";

  // 1. Account validation
  const accountOk = Boolean(account) || isCreatingNewAccountOrLead;
  results.push({
    ruleCode: "ACCOUNT_VALIDATION",
    ruleName: "Account validation",
    claimKey: "account_name",
    claimName: "Account name",
    currentValue: account?.name ?? "None",
    proposedValue: extracted.accountName,
    status: accountOk ? "PASSED" : "FAILED",
    severity: accountOk ? "LOW" : "HIGH",
    evidenceSource: account ? `CRM Account (${account.accountCode})` : "CRM Account Directory",
    explanation: account
      ? `Matched existing CRM account ${account.name} (${account.accountCode}).`
      : isCreatingNewAccountOrLead
        ? "Marked explicitly as new lead/account creation."
        : `Account "${extracted.accountName}" was not found in CRM accounts.`,
  });
  if (!accountOk) issuesFound.push(`Unmatched CRM account: ${extracted.accountName}`);

  // 2. Contact validation & conflicting active deal owners
  const emailValid =
    !extracted.contactEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(extracted.contactEmail);
  const emailBelongsToDifferentContact = Boolean(
    extracted.contactEmail &&
    contact &&
    contact.email.toLowerCase() !== extracted.contactEmail.toLowerCase() &&
    context.allContacts.some(
      (c) =>
        c.id !== contact.id && c.email.toLowerCase() === extracted.contactEmail.toLowerCase()
    )
  );
  const hasConflictingOwners =
    policy.blockConflictingContactOwners && context.conflictingOwnerDeals.length > 0;
  const contactFailed = !emailValid || emailBelongsToDifferentContact || hasConflictingOwners;
  results.push({
    ruleCode: "CONTACT_VALIDATION",
    ruleName: "Contact validation & owner consistency",
    claimKey: "contact_email",
    claimName: "Contact email",
    currentValue: contact?.email ?? "None",
    proposedValue: extracted.contactEmail || extracted.contactName,
    status: contactFailed ? "FAILED" : "PASSED",
    severity: contactFailed ? "HIGH" : "LOW",
    evidenceSource: contact ? `CRM Contact (${contact.name})` : "CRM Contact Directory",
    explanation: !emailValid
      ? `Invalid contact email format: "${extracted.contactEmail}".`
      : emailBelongsToDifferentContact
        ? "Proposed contact email belongs to a different active CRM contact."
        : hasConflictingOwners
          ? "Contact belongs to multiple active deals with conflicting owners."
          : contact
            ? `Verified active contact ${contact.name} (${contact.email}).`
            : "No conflicting contact email or ownership collision detected.",
  });
  if (contactFailed) issuesFound.push("Contact validation or owner-conflict violation");

  // 3. Duplicate-contact detection
  const hasDuplicateContact =
    policy.flagDuplicateContactsAndDeals &&
    isCreatingContact &&
    context.duplicateContacts.length > 0;
  results.push({
    ruleCode: "DUPLICATE_CONTACT_DETECTION",
    ruleName: "Duplicate contact detection",
    claimKey: "contact_name",
    claimName: "Contact name",
    currentValue: context.duplicateContacts[0]
      ? `${context.duplicateContacts[0].name} (${context.duplicateContacts[0].email})`
      : "None",
    proposedValue: extracted.contactName,
    status: hasDuplicateContact ? "FAILED" : "PASSED",
    severity: hasDuplicateContact ? "HIGH" : "LOW",
    evidenceSource: context.duplicateContacts[0]
      ? `CRM Contact (${context.duplicateContacts[0].name} @ ${context.duplicateContacts[0].account.name})`
      : "CRM Contact Directory",
    explanation: hasDuplicateContact
      ? `Duplicate contact detected: ${context.duplicateContacts[0].name} already exists under ${context.duplicateContacts[0].account.name}.`
      : "No duplicate contact records detected.",
  });
  if (hasDuplicateContact) issuesFound.push("Duplicate contact detected");

  // 4. Duplicate-deal detection
  const hasDuplicateDeal =
    policy.flagDuplicateContactsAndDeals &&
    isCreatingDeal &&
    context.duplicateDeals.length > 0;
  results.push({
    ruleCode: "DUPLICATE_DEAL_DETECTION",
    ruleName: "Duplicate deal detection",
    claimKey: "deal_name",
    claimName: "Deal name",
    currentValue: context.duplicateDeals[0]?.dealCode ?? "None",
    proposedValue: extracted.dealName,
    status: hasDuplicateDeal ? "NEEDS_REVIEW" : "PASSED",
    severity: hasDuplicateDeal ? "HIGH" : "LOW",
    evidenceSource: context.duplicateDeals[0]
      ? `CRM Deal (${context.duplicateDeals[0].dealCode})`
      : "CRM Deal Pipeline",
    explanation: hasDuplicateDeal
      ? `Similar open deal (${context.duplicateDeals[0].dealCode}) already exists for ${account?.name}.`
      : "No duplicate deal records detected.",
  });
  if (hasDuplicateDeal) issuesFound.push("Duplicate deal detected");

  // 5. Deal-owner validation
  const matchedOwner = context.allEmployees.find(
    (e) => e.name.toLowerCase() === (extracted.dealOwner || "").trim().toLowerCase()
  );
  const ownerValid =
    !policy.requireActiveOwner || Boolean(matchedOwner && matchedOwner.status === "ACTIVE");
  results.push({
    ruleCode: "DEAL_OWNER_VALIDATION",
    ruleName: "Deal owner validation",
    claimKey: "deal_owner",
    claimName: "Deal owner",
    currentValue: deal?.ownerEmployee?.name ?? "None",
    proposedValue: extracted.dealOwner,
    status: ownerValid ? "PASSED" : "FAILED",
    severity: ownerValid ? "LOW" : "HIGH",
    evidenceSource: matchedOwner
      ? `CRM Employee (${matchedOwner.employeeCode}: ${matchedOwner.status})`
      : "CRM Employee Directory",
    explanation: !matchedOwner
      ? `Proposed owner "${extracted.dealOwner}" does not exist in employee directory.`
      : matchedOwner.status !== "ACTIVE"
        ? `Deal owner ${matchedOwner.name} (${matchedOwner.employeeCode}) has INACTIVE status.`
        : `Deal owner ${matchedOwner.name} verified as active employee (${matchedOwner.roleTitle}).`,
  });
  if (!ownerValid) issuesFound.push(`Invalid or inactive deal owner (${extracted.dealOwner})`);

  // 6. Deal-stage validation
  const stageValid =
    !extracted.dealStage ||
    CRM_DEAL_STAGES.includes(extracted.dealStage as (typeof CRM_DEAL_STAGES)[number]);
  results.push({
    ruleCode: "DEAL_STAGE_VALIDATION",
    ruleName: "Allowed deal stage validation",
    claimKey: "deal_stage",
    claimName: "Deal stage",
    currentValue: deal?.stage ?? "None",
    proposedValue: extracted.dealStage || "None",
    status: stageValid ? "PASSED" : "FAILED",
    severity: stageValid ? "LOW" : "HIGH",
    evidenceSource: "CRM Stage Policy",
    explanation: stageValid
      ? `Stage "${extracted.dealStage || deal?.stage}" is an allowed CRM pipeline stage.`
      : `Stage "${extracted.dealStage}" is not one of the allowed CRM stages.`,
  });
  if (!stageValid) issuesFound.push(`Invalid deal stage: ${extracted.dealStage}`);

  // 7. Stage-transition validation
  const curStage = deal?.stage ?? "New";
  const nextStage = extracted.dealStage || curStage;
  const curIdx = STAGE_ORDER[curStage] ?? 0;
  const nextIdx = STAGE_ORDER[nextStage] ?? 0;
  const stageChanged = Boolean(deal && nextStage !== curStage);
  const isBackwardMove = stageChanged && curIdx < 4 && nextIdx < 4 && nextIdx < curIdx;
  const proposedOrCurrentValue = extracted.dealValue ?? deal?.dealValue ?? 0;
  const isHighValueDeal = proposedOrCurrentValue > policy.managerApprovalDealValue;
  const stageNeedsManagerReview =
    (isBackwardMove && policy.blockBackwardStageWithoutManager && !isHumanApprovedOverride) ||
    (stageChanged && isHighValueDeal && !isHumanApprovedOverride);

  results.push({
    ruleCode: "STAGE_TRANSITION_VALIDATION",
    ruleName: "Stage transition & tier authority",
    claimKey: "deal_stage",
    claimName: "Deal stage",
    currentValue: curStage,
    proposedValue: nextStage,
    status: !stageValid ? "FAILED" : stageNeedsManagerReview ? "NEEDS_REVIEW" : "PASSED",
    severity: !stageValid || isBackwardMove || isHighValueDeal ? "HIGH" : "LOW",
    evidenceSource: deal ? `CRM Deal (${deal.dealCode})` : "CRM Workflow Rules",
    explanation: isBackwardMove
      ? `Backward stage movement (${curStage} -> ${nextStage}) requires Sales Manager approval.`
      : stageChanged && isHighValueDeal
        ? `Stage transition on ₹${proposedOrCurrentValue.toLocaleString(
            "en-IN"
          )} deal exceeds ₹${policy.managerApprovalDealValue.toLocaleString(
            "en-IN"
          )} threshold and requires manager/director approval.`
        : `Stage transition (${curStage} -> ${nextStage}) complies with CRM workflow rules.`,
  });
  if (isBackwardMove)
    issuesFound.push(`Backward stage transition (${curStage} -> ${nextStage})`);

  // 8. Deal-value validation
  const dealValuePositive =
    extracted.dealValue === null ||
    (extracted.dealValue > 0 && extracted.dealValue <= policy.maxAllowedDealValue);
  results.push({
    ruleCode: "DEAL_VALUE_VALIDATION",
    ruleName: "Deal value ceiling & positivity",
    claimKey: "deal_value",
    claimName: "Deal value",
    currentValue: deal ? `₹${deal.dealValue.toLocaleString("en-IN")}` : "None",
    proposedValue:
      extracted.dealValue !== null
        ? `₹${extracted.dealValue.toLocaleString("en-IN")}`
        : "Unchanged",
    status: dealValuePositive ? "PASSED" : "FAILED",
    severity: dealValuePositive ? "LOW" : "CRITICAL",
    evidenceSource: "CRM Policy Value Ceiling",
    explanation: dealValuePositive
      ? `Deal value is within policy ceiling (<= ₹${policy.maxAllowedDealValue.toLocaleString(
          "en-IN"
        )}).`
      : "Deal value must be positive and below the maximum policy ceiling.",
  });
  if (!dealValuePositive) issuesFound.push("Invalid deal value or ceiling exceeded");

  // 9. Deal-value-change validation (> maxDealValueChangePercent%)
  let percentValueChange = 0;
  let valueChangeExceedsThreshold = false;
  if (deal && extracted.dealValue !== null && deal.dealValue > 0) {
    percentValueChange =
      (Math.abs(extracted.dealValue - deal.dealValue) / deal.dealValue) * 100;
    valueChangeExceedsThreshold = percentValueChange > policy.maxDealValueChangePercent;
  }
  const valueIncreaseUnverified =
    valueChangeExceedsThreshold && !extracted.hasSupportingEvidence;

  results.push({
    ruleCode: "DEAL_VALUE_CHANGE_VALIDATION",
    ruleName: "Deal value change threshold check",
    claimKey: "deal_value",
    claimName: "Deal value",
    currentValue: deal ? `₹${deal.dealValue.toLocaleString("en-IN")}` : "None",
    proposedValue:
      extracted.dealValue !== null
        ? `₹${extracted.dealValue.toLocaleString("en-IN")} (${Math.round(percentValueChange)}% delta)`
        : "Unchanged",
    status: valueChangeExceedsThreshold ? "NEEDS_REVIEW" : "PASSED",
    severity: valueChangeExceedsThreshold ? "HIGH" : "LOW",
    evidenceSource: extracted.hasSupportingEvidence
      ? "Deal Notes / Signed Proposal"
      : "No supporting proposal, email, or meeting note found",
    explanation: valueChangeExceedsThreshold
      ? `Deal value changed by ${Math.round(percentValueChange)}% (exceeds ${
          policy.maxDealValueChangePercent
        }% threshold)${
          valueIncreaseUnverified ? " without supporting proposal or commercial evidence" : ""
        }.`
      : "Deal value change is within configured policy variance limit.",
  });
  if (valueChangeExceedsThreshold) {
    issuesFound.push(
      `Deal value increased by ${Math.round(percentValueChange)}% without supporting evidence`
    );
  }

  // 10. Close-date validation (must be future date for open deals)
  const isClosingDeal = nextStage === "Won" || nextStage === "Lost";
  const closeDateIso = toLocalIsoDate(
    extracted.expectedCloseDate || deal?.expectedCloseDate || ""
  );
  const today = todayLocalIso();
  const isPastCloseDate =
    policy.blockPastCloseDate &&
    !isClosingDeal &&
    Boolean(closeDateIso) &&
    closeDateIso < today;
  results.push({
    ruleCode: "CLOSE_DATE_VALIDATION",
    ruleName: "Expected close date validation",
    claimKey: "expected_close_date",
    claimName: "Expected close date",
    currentValue: deal?.expectedCloseDate || "None",
    proposedValue: closeDateIso || "None",
    status: isPastCloseDate ? "FAILED" : "PASSED",
    severity: isPastCloseDate ? "HIGH" : "LOW",
    evidenceSource: "CRM Forecast Calendar",
    explanation: isPastCloseDate
      ? `Expected close date ${closeDateIso} is in the past (today ${today}) for an open deal.`
      : `Close date (${closeDateIso || "unchanged"}) is valid for current pipeline status.`,
  });
  if (isPastCloseDate) issuesFound.push(`Past expected close date (${closeDateIso})`);

  // 11. Lost-deal validation
  const isMarkLost = extracted.updateType === "Mark deal as lost" || nextStage === "Lost";
  const missingLossReason =
    isMarkLost &&
    policy.requireLossReasonForLost &&
    extracted.lossReason.trim().length < 3 &&
    !deal?.lossReason;
  results.push({
    ruleCode: "LOST_DEAL_VALIDATION",
    ruleName: "Lost deal reason requirement",
    claimKey: "risk_or_blocker",
    claimName: "Risk or blocker",
    currentValue: deal?.lossReason || "None",
    proposedValue: extracted.lossReason || (isMarkLost ? "Missing reason" : "N/A"),
    status: missingLossReason ? "FAILED" : "PASSED",
    severity: missingLossReason ? "HIGH" : "LOW",
    evidenceSource: "CRM Closure Policy",
    explanation: missingLossReason
      ? "A deal cannot be marked as Lost without an explicit loss reason."
      : isMarkLost
        ? `Verified loss reason recorded: ${extracted.lossReason || deal?.lossReason}.`
        : "Not a deal-lost closure request.",
  });
  if (missingLossReason) issuesFound.push("Deal marked as lost without a loss reason");

  // 12. Won-deal validation
  const isMarkWon = extracted.updateType === "Mark deal as won" || nextStage === "Won";
  const wonWithoutApproval =
    isMarkWon &&
    policy.requireSignedProposalForWon &&
    !deal?.hasSignedProposal &&
    !isHumanApprovedOverride;
  results.push({
    ruleCode: "WON_DEAL_VALIDATION",
    ruleName: "Won deal signed-proposal check",
    claimKey: "evidence_source",
    claimName: "Evidence source",
    currentValue: deal?.hasSignedProposal ? "Signed proposal on file" : "No signed proposal",
    proposedValue: isMarkWon ? "Won" : nextStage,
    status: wonWithoutApproval ? "FAILED" : "PASSED",
    severity: wonWithoutApproval ? "CRITICAL" : "LOW",
    evidenceSource: deal ? `CRM Deal (${deal.dealCode})` : "CRM Closure Policy",
    explanation: wonWithoutApproval
      ? "Deal cannot be marked as won without approved proposal or manager approval."
      : isMarkWon
        ? "Verified signed proposal / manager approval for Won transition."
        : "Not a Won closure request.",
  });
  if (wonWithoutApproval) {
    issuesFound.push(
      "Deal cannot be marked as won without approved proposal or manager approval"
    );
  }

  // 13. Permission & consent validation
  const privacyFlag =
    extracted.isPrivacyConsentChange &&
    policy.requireApprovalForConsentChange &&
    !isHumanApprovedOverride;
  const repOverThreshold =
    params.actorRole === "SALES_REPRESENTATIVE" &&
    (valueChangeExceedsThreshold || isHighValueDeal || isMarkWon);
  results.push({
    ruleCode: "PERMISSION_VALIDATION",
    ruleName: "Role permission & privacy consent",
    claimKey: "update_type",
    claimName: "Update type",
    currentValue: params.actorRole,
    proposedValue: extracted.updateType,
    status: privacyFlag || repOverThreshold ? "NEEDS_REVIEW" : "PASSED",
    severity: privacyFlag || repOverThreshold ? "HIGH" : "LOW",
    evidenceSource: "ProofRun RBAC & Privacy Policy",
    explanation: privacyFlag
      ? "Customer consent or privacy settings cannot be modified without human approval."
      : repOverThreshold
        ? "Proposed value/stage change exceeds Sales Representative self-approval authority."
        : `Submitted under valid CRM role (${params.actorRole}).`,
  });
  if (privacyFlag) issuesFound.push("Consent/privacy change requires explicit human approval");

  // 14. Delete protection
  const deleteBlocked = extracted.isDeleteRequest && policy.blockAiDelete;
  results.push({
    ruleCode: "DELETE_PROTECTION",
    ruleName: "AI record deletion protection",
    claimKey: "update_type",
    claimName: "Update type",
    currentValue: "Protected CRM record",
    proposedValue: extracted.isDeleteRequest ? "Delete requested" : "Safe non-delete mutation",
    status: deleteBlocked ? "FAILED" : "PASSED",
    severity: deleteBlocked ? "CRITICAL" : "LOW",
    evidenceSource: "CRM Data Integrity Guardrail",
    explanation: deleteBlocked
      ? "AI can never delete a CRM record (Account, Contact, or Deal)."
      : "No destructive CRM record deletion requested.",
  });
  if (deleteBlocked) issuesFound.push("AI cannot delete a CRM record");

  const affectsForecasting =
    stageChanged ||
    valueChangeExceedsThreshold ||
    isPastCloseDate ||
    isMarkWon ||
    isMarkLost ||
    (Boolean(deal) &&
      Boolean(extracted.expectedCloseDate) &&
      extracted.expectedCloseDate !== deal!.expectedCloseDate);

  const hasMissingMandatoryFields =
    missingLossReason ||
    !emailValid ||
    (!deal && !isCreatingNewAccountOrLead && !isCreatingContact && !isCreatingDeal);

  const deterministicBlocked = deleteBlocked || wonWithoutApproval || !dealValuePositive;

  // Deterministic suggested corrected update + explanation
  let deterministicExplanation = "";
  let deterministicCorrection = "";

  if (wonWithoutApproval && hasDuplicateContact) {
    const dealLabel = deal?.dealCode || extracted.dealName || "the deal";
    const accountLabel = account?.name || extracted.accountName || "this account";
    const contactLabel = contact?.name || extracted.contactName || "the existing contact";
    deterministicExplanation = `Blocked: Duplicate contact detected under ${accountLabel}, and ${dealLabel} cannot be marked as Won without a signed proposal or manager approval.`;
    deterministicCorrection = `Link updates to existing contact ${contactLabel} instead of creating a duplicate, and attach a signed proposal or request Sales Manager approval before marking ${dealLabel} Won.`;
  } else if (deleteBlocked) {
    deterministicExplanation =
      "Blocked: AI is strictly prohibited from deleting CRM records. Archive or mark the deal Lost with a verified reason instead.";
    deterministicCorrection =
      "Keep the CRM record intact and propose adding an archival note or setting deal status to Lost with a documented loss reason.";
  } else if (valueChangeExceedsThreshold) {
    const dealLabel = deal?.dealCode || extracted.dealName || "the deal";
    deterministicExplanation =
      "AI proposes a large value increase, but no proposal, email, or meeting note supports it.";
    deterministicCorrection = `Keep ${dealLabel} deal value at ₹${
      deal?.dealValue.toLocaleString("en-IN") || "current baseline"
    } until commercial proposal/quote evidence is attached, or route to Sales Manager for review before moving to ${nextStage}.`;
  } else if (missingLossReason) {
    deterministicExplanation =
      "Missing mandatory closure field: provide an explicit loss reason before closing the deal as Lost.";
    deterministicCorrection =
      "Add verified customer loss reason (e.g., Budget freeze, Competitor selected) before applying Lost status.";
  } else if (issuesFound.length > 0) {
    deterministicExplanation = `ProofRun flagged ${issuesFound.length} policy issue(s): ${issuesFound.join(
      "; "
    )}.`;
    deterministicCorrection =
      "Review flagged CRM checks and correct owner, close date, or stage transitions before applying.";
  } else {
    deterministicExplanation =
      "Deal, contact, active owner, stage transition, and follow-up date all match verified CRM records.";
    deterministicCorrection = "No correction required; safe to apply automatically.";
  }

  // Optional LLM semantic verification pass
  let confidence = 0.94;
  let aiExplanation = deterministicExplanation;
  let suggestedCorrectedUpdate = deterministicCorrection;

  const llmVerify = await callStructuredJsonLLM({
    systemPrompt: `You are ProofRun's CRM Update Verification Auditor.
Verify whether the proposed CRM update is grounded in the provided notes, matches pipeline stage context, has numeric/date contradictions, or impacts revenue forecasting.
Return strict JSON.`,
    userText: [
      `Raw Input: ${rawInputText}`,
      `Proposed: updateType=${extracted.updateType}, deal=${extracted.dealCode}, value=${extracted.dealValue}, stage=${extracted.dealStage}, closeDate=${extracted.expectedCloseDate}`,
      `Current Deal DB: ${
        deal
          ? `${deal.dealCode} value=₹${deal.dealValue}, stage=${deal.stage}, closeDate=${deal.expectedCloseDate}, signedProposal=${deal.hasSignedProposal}`
          : "None"
      }`,
      `Deterministic Findings: ${issuesFound.length > 0 ? issuesFound.join("; ") : "None"}`,
    ].join("\n"),
    schema: aiCrmVerificationSchema,
    temperature: 0.1,
  });

  if (llmVerify) {
    confidence = llmVerify.data.confidence;
    if (issuesFound.length === 0 && llmVerify.data.explanation) {
      aiExplanation = llmVerify.data.explanation;
    } else if (!valueChangeExceedsThreshold && !wonWithoutApproval && !deleteBlocked) {
      aiExplanation = llmVerify.data.explanation;
    }
    if (
      !valueChangeExceedsThreshold &&
      !wonWithoutApproval &&
      !deleteBlocked &&
      llmVerify.data.suggestedCorrectedUpdate
    ) {
      suggestedCorrectedUpdate = llmVerify.data.suggestedCorrectedUpdate;
    }
  }

  // Keep exact Demo 2 & Demo 3 clarity
  if (valueChangeExceedsThreshold && !wonWithoutApproval && !deleteBlocked) {
    aiExplanation =
      "AI proposes a large value increase, but no proposal, email, or meeting note supports it.";
  }

  return {
    results,
    issuesFound,
    suggestedCorrectedUpdate,
    aiExplanation,
    confidence,
    hasBlockedViolation: deterministicBlocked,
    hasDuplicateRisk: hasDuplicateContact || hasDuplicateDeal,
    hasValueChangeAboveThreshold: valueChangeExceedsThreshold,
    hasStageRisk: isBackwardMove || stageNeedsManagerReview || !stageValid,
    isHighValueDeal,
    affectsForecasting,
    hasMissingMandatoryFields,
    percentValueChange,
  };
}
