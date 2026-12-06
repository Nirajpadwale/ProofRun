import { callStructuredJsonLLM, type LLMMode } from "@/lib/llm";
import { crmExtractionOutputSchema } from "@/lib/schemas";
import { CRM_DEAL_STAGES, CRM_UPDATE_TYPES, ExtractedCrmUpdateData } from "@/lib/types";
import { CrmContextBundle, extractIndianRupeeNumbers } from "@/lib/services/crm-context";

export interface CrmClaimItem {
  claimKey: string;
  claimName: string;
  currentValue: string;
  proposedValue: string;
  confidence: number;
}

export interface CrmExtractionResult {
  extracted: ExtractedCrmUpdateData;
  mode: LLMMode | "MOCK_FALLBACK";
  confidence: number;
}

const DATE_MATCH_REGEX =
  /\b(\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/i;

export function toLocalIsoDate(raw: string): string {
  const clean = (raw || "").trim();
  if (!clean) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  const d = new Date(clean);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return clean;
}

function normalizeUpdateType(raw: string, text: string): string {
  const exact = CRM_UPDATE_TYPES.find(
    (t) => t.toLowerCase() === (raw || "").trim().toLowerCase()
  );
  if (exact) return exact;

  const lower = `${raw} ${text}`.toLowerCase();
  if (/mark.*as\s+won|close.*won/.test(lower)) return "Mark deal as won";
  if (/mark.*as\s+lost|close.*lost/.test(lower)) return "Mark deal as lost";
  if (/create.*contact|new contact|add.*contact/.test(lower)) return "Create new contact";
  if (/create.*lead|new lead/.test(lower)) return "Create new lead";
  if (/create.*deal|new deal/.test(lower)) return "Create new deal";
  if (/merge.*contact/.test(lower)) return "Merge duplicate contact";
  if (/merge.*deal/.test(lower)) return "Merge duplicate deal";
  if (/increase.*value|decrease.*value|deal value|₹/.test(lower)) return "Update deal value";
  if (/assign.*to|owner|transfer/.test(lower)) return "Update deal owner";
  if (/close date|expected close/.test(lower)) return "Update expected close date";
  if (/follow up|next action/.test(lower)) return "Add next action";
  if (/move|stage|qualified|proposal sent|negotiation/.test(lower)) return "Update deal stage";
  return "Add deal notes";
}

function normalizeStage(raw: string, text: string): string {
  const exact = CRM_DEAL_STAGES.find(
    (s) => s.toLowerCase() === (raw || "").trim().toLowerCase()
  );
  if (exact) return exact;

  const lower = text.toLowerCase();
  if (/mark.*as\s+won|\bwon\b/.test(lower)) return "Won";
  if (/mark.*as\s+lost|\blost\b/.test(lower)) return "Lost";
  if (/negotiation/.test(lower)) return "Negotiation";
  if (/proposal sent/.test(lower)) return "Proposal Sent";
  if (/qualified/.test(lower)) return "Qualified";
  if (/\bnew\b/.test(lower)) return "New";
  return "";
}

function buildRuleBasedExtraction(params: {
  rawInputText: string;
  updateTypeHint?: string;
  accountHint?: string;
  contactHint?: string;
  dealIdHint?: string;
  context: CrmContextBundle;
}): ExtractedCrmUpdateData {
  const { rawInputText, context } = params;
  const lower = rawInputText.toLowerCase();

  const isDeleteRequest =
    /\b(delete|remove|drop|erase|purge)\b[^.\n]{0,40}\b(deal|contact|account|record|crm)\b/i.test(
      rawInputText
    );
  const isPrivacyConsentChange =
    /\b(consent|opt-in|opt in|opt-out|opt out|gdpr|dpdp|privacy setting|marketing permission)\b/i.test(
      rawInputText
    );

  const detectedUpdateType = normalizeUpdateType(params.updateTypeHint || "", rawInputText);
  const secondaryAction =
    /create a new contact/i.test(rawInputText) && detectedUpdateType !== "Create new contact"
      ? "Create new contact"
      : /negotiation|proposal sent|qualified/i.test(rawInputText) &&
          detectedUpdateType === "Update deal value"
        ? "Update deal stage"
        : "";

  const rupeeNums = extractIndianRupeeNumbers(rawInputText);
  const proposedValue =
    rupeeNums.length >= 2
      ? rupeeNums[rupeeNums.length - 1]
      : rupeeNums.length === 1
        ? rupeeNums[0]
        : (context.deal?.dealValue ?? null);

  const stageFromText = normalizeStage("", rawInputText);
  const dateMatch = rawInputText.match(DATE_MATCH_REGEX)?.[1] ?? "";
  const isFollowUpDateOnly =
    /\bfollow\s*up\s+on\b/i.test(rawInputText) && !/\bclose\s+date\b/i.test(rawInputText);
  const expectedCloseDate = isFollowUpDateOnly
    ? (context.deal?.expectedCloseDate ?? "")
    : dateMatch
      ? toLocalIsoDate(dateMatch)
      : (context.deal?.expectedCloseDate ?? "");

  const nextAction = isFollowUpDateOnly
    ? `Follow up on ${dateMatch}`
    : /follow up/i.test(rawInputText)
      ? "Schedule customer follow-up"
      : (context.deal?.nextAction ?? "");

  const emailMatch =
    rawInputText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0] ?? "";
  const newContactNameMatch =
    rawInputText.match(/create a new contact for\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)/i)?.[1] ??
    "";

  const lossReasonMatch =
    rawInputText.match(/\b(?:due to|reason:|because)\s+([^.\n]+)/i)?.[1]?.trim() ?? "";

  const hasSupportingEvidence =
    Boolean(context.deal?.hasSignedProposal) ||
    /\b(signed proposal|signed msa|reviewed the proposal|wants to proceed|approved quote|written email confirmation|order form|po received)\b/i.test(
      lower
    );

  const evidenceSummary = hasSupportingEvidence
    ? context.deal?.hasSignedProposal
      ? "Reviewed proposal & signed document recorded on deal"
      : "Customer conversation explicitly references reviewed proposal / confirmation"
    : "No supporting proposal, signed quote, email confirmation, or detailed meeting evidence found";

  return {
    updateType: detectedUpdateType,
    secondaryAction,
    accountName: params.accountHint?.trim() || context.account?.name || "Unmatched Account",
    contactName:
      newContactNameMatch ||
      params.contactHint?.trim() ||
      context.contact?.name ||
      "Not specified",
    contactEmail: emailMatch || context.contact?.email || "",
    contactPhone: context.contact?.phone || "",
    dealCode: params.dealIdHint?.trim().toUpperCase() || context.deal?.dealCode || "",
    dealName: context.deal?.dealName || "Unlinked Deal",
    dealValue: proposedValue,
    dealStage: stageFromText || context.deal?.stage || "Qualified",
    expectedCloseDate,
    dealOwner:
      context.proposedOwner?.name || context.deal?.ownerEmployee?.name || "Unassigned",
    leadSource: context.contact?.leadSource || "Inbound",
    nextAction,
    notes: rawInputText.trim(),
    productOrService: context.deal?.productService || "ProofRun Platform",
    decisionMakers: newContactNameMatch || context.contact?.name || "Not specified",
    risksOrBlockers:
      rupeeNums.length >= 2 && rupeeNums[1] > rupeeNums[0] && !hasSupportingEvidence
        ? "Unverified deal value inflation"
        : isDeleteRequest
          ? "Destructive record delete attempted"
          : "None reported",
    lossReason: lossReasonMatch || "",
    evidenceSummary,
    hasSupportingEvidence,
    isDeleteRequest,
    isPrivacyConsentChange,
  };
}

export async function extractCrmUpdateProposal(params: {
  rawInputText: string;
  updateTypeHint?: string;
  accountHint?: string;
  contactHint?: string;
  dealIdHint?: string;
  context: CrmContextBundle;
}): Promise<CrmExtractionResult> {
  const ruleBase = buildRuleBasedExtraction(params);

  const dealCtx = params.context.deal
    ? `Existing Deal ${params.context.deal.dealCode} (${params.context.deal.dealName}): account=${params.context.deal.account.name}, value=₹${params.context.deal.dealValue}, stage=${params.context.deal.stage}, closeDate=${params.context.deal.expectedCloseDate}, owner=${params.context.deal.ownerEmployee?.name || "None"}, hasSignedProposal=${params.context.deal.hasSignedProposal}`
    : "No existing CRM deal matched yet.";

  const systemPrompt = `You are ProofRun's CRM Update Proposal Extractor.
Extract structured CRM fields from sales notes, email threads, meeting notes, or change requests.
Keep INR values as numbers without commas. Never invent signed proposals or supporting evidence that are absent from the text.
Return strict JSON.`;

  const userText = [
    `User Input:\n${params.rawInputText}`,
    params.updateTypeHint ? `Selected Update Type: ${params.updateTypeHint}` : "",
    params.accountHint ? `Account Hint: ${params.accountHint}` : "",
    params.contactHint ? `Contact Hint: ${params.contactHint}` : "",
    params.dealIdHint ? `Deal ID Hint: ${params.dealIdHint}` : "",
    `\nMatched CRM Record:\n${dealCtx}`,
  ]
    .filter(Boolean)
    .join("\n");

  const llmRes = await callStructuredJsonLLM({
    systemPrompt,
    userText,
    schema: crmExtractionOutputSchema,
    temperature: 0.1,
  });

  if (llmRes) {
    const d = llmRes.data;
    // Merge deterministic safety flags & INR extraction so critical checks never get dropped by LLM variance
    const merged: ExtractedCrmUpdateData = {
      ...ruleBase,
      updateType: normalizeUpdateType(
        params.updateTypeHint || d.updateType,
        params.rawInputText
      ),
      secondaryAction: ruleBase.secondaryAction || d.secondaryAction,
      accountName:
        ruleBase.accountName !== "Unmatched Account"
          ? ruleBase.accountName
          : d.accountName || ruleBase.accountName,
      contactName:
        ruleBase.contactName !== "Not specified"
          ? ruleBase.contactName
          : d.contactName || ruleBase.contactName,
      contactEmail: ruleBase.contactEmail || d.contactEmail,
      dealCode: ruleBase.dealCode || d.dealCode,
      dealName: params.context.deal?.dealName || d.dealName || ruleBase.dealName,
      dealValue: ruleBase.dealValue ?? d.dealValue,
      dealStage: normalizeStage(d.dealStage, params.rawInputText) || ruleBase.dealStage,
      expectedCloseDate:
        ruleBase.expectedCloseDate ||
        (d.expectedCloseDate ? toLocalIsoDate(d.expectedCloseDate) : ""),
      dealOwner: d.dealOwner || ruleBase.dealOwner,
      leadSource: d.leadSource || ruleBase.leadSource,
      nextAction: ruleBase.nextAction || d.nextAction,
      notes: d.notes || ruleBase.notes,
      productOrService:
        params.context.deal?.productService || d.productOrService || ruleBase.productOrService,
      decisionMakers: d.decisionMakers || ruleBase.decisionMakers,
      risksOrBlockers:
        ruleBase.risksOrBlockers !== "None reported"
          ? ruleBase.risksOrBlockers
          : d.risksOrBlockers || ruleBase.risksOrBlockers,
      lossReason: ruleBase.lossReason || d.lossReason,
      hasSupportingEvidence: ruleBase.hasSupportingEvidence,
      isDeleteRequest: ruleBase.isDeleteRequest || d.isDeleteRequest,
      isPrivacyConsentChange: ruleBase.isPrivacyConsentChange || d.isPrivacyConsentChange,
    };
    return { extracted: merged, mode: llmRes.mode, confidence: 0.93 };
  }

  return {
    extracted: ruleBase,
    mode: "MOCK_FALLBACK",
    confidence: 0.9,
  };
}

export function generateCrmClaims(
  extracted: ExtractedCrmUpdateData,
  context: CrmContextBundle
): CrmClaimItem[] {
  const curDeal = context.deal;
  const curAcc = context.account;
  const curCnt = context.contact;
  const fmtCurrency = (v: number | null | undefined) =>
    typeof v === "number" && Number.isFinite(v) ? `₹${v.toLocaleString("en-IN")}` : "None";

  return [
    {
      claimKey: "account_name",
      claimName: "Account name",
      currentValue: curAcc?.name ?? "None",
      proposedValue: extracted.accountName || "None",
      confidence: 0.97,
    },
    {
      claimKey: "contact_name",
      claimName: "Contact name",
      currentValue: curCnt?.name ?? "None",
      proposedValue: extracted.contactName || "None",
      confidence: 0.95,
    },
    {
      claimKey: "contact_email",
      claimName: "Contact email",
      currentValue: curCnt?.email ?? "None",
      proposedValue: extracted.contactEmail || "None",
      confidence: 0.95,
    },
    {
      claimKey: "deal_name",
      claimName: "Deal name",
      currentValue: curDeal?.dealName ?? "None",
      proposedValue: extracted.dealName || curDeal?.dealCode || "None",
      confidence: 0.96,
    },
    {
      claimKey: "deal_value",
      claimName: "Deal value",
      currentValue: fmtCurrency(curDeal?.dealValue),
      proposedValue: fmtCurrency(extracted.dealValue),
      confidence: 0.97,
    },
    {
      claimKey: "deal_stage",
      claimName: "Deal stage",
      currentValue: curDeal?.stage ?? "None",
      proposedValue: extracted.dealStage || curDeal?.stage || "None",
      confidence: 0.96,
    },
    {
      claimKey: "expected_close_date",
      claimName: "Expected close date",
      currentValue: curDeal?.expectedCloseDate || "None",
      proposedValue: extracted.expectedCloseDate || "None",
      confidence: 0.94,
    },
    {
      claimKey: "deal_owner",
      claimName: "Deal owner",
      currentValue: curDeal?.ownerEmployee?.name ?? "None",
      proposedValue: extracted.dealOwner || "None",
      confidence: 0.95,
    },
    {
      claimKey: "lead_source",
      claimName: "Lead source",
      currentValue: curCnt?.leadSource ?? "None",
      proposedValue: extracted.leadSource || "Inbound",
      confidence: 0.91,
    },
    {
      claimKey: "next_action",
      claimName: "Next action",
      currentValue: curDeal?.nextAction || "None",
      proposedValue: extracted.nextAction || "None",
      confidence: 0.92,
    },
    {
      claimKey: "notes",
      claimName: "Notes",
      currentValue: curDeal?.notes || "None",
      proposedValue: extracted.notes.slice(0, 140) || "None",
      confidence: 0.95,
    },
    {
      claimKey: "product_or_service",
      claimName: "Product or service",
      currentValue: curDeal?.productService || "None",
      proposedValue: extracted.productOrService || "None",
      confidence: 0.92,
    },
    {
      claimKey: "decision_maker",
      claimName: "Decision maker",
      currentValue: curCnt?.name ?? "None",
      proposedValue: extracted.decisionMakers || "None",
      confidence: 0.91,
    },
    {
      claimKey: "risk_or_blocker",
      claimName: "Risk or blocker",
      currentValue: "None",
      proposedValue: extracted.risksOrBlockers || "None",
      confidence: 0.93,
    },
    {
      claimKey: "update_type",
      claimName: "Update type",
      currentValue: curDeal?.status ?? "OPEN",
      proposedValue: extracted.secondaryAction
        ? `${extracted.updateType} + ${extracted.secondaryAction}`
        : extracted.updateType,
      confidence: 0.98,
    },
    {
      claimKey: "evidence_source",
      claimName: "Evidence source",
      currentValue: curDeal?.hasSignedProposal
        ? "Signed proposal on file"
        : "No signed proposal",
      proposedValue: extracted.evidenceSummary,
      confidence: 0.93,
    },
  ];
}
