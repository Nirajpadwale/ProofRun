import { describe, expect, it, vi, beforeEach } from "vitest";
import type { CrmAccount, CrmEmployee, CrmPolicy } from "@prisma/client";
import type { ExtractedCrmUpdateData } from "@/lib/types";
import type {
  CrmContextBundle,
  FullCrmContact,
  FullCrmDeal,
} from "@/lib/services/crm-context";

vi.mock("@/lib/llm", () => ({
  callStructuredJsonLLM: vi.fn().mockResolvedValue(null),
}));

import {
  validateCrmUpdateProposal,
  type CrmValidationSummary,
} from "@/lib/services/crm-validator";
import { calculateCrmRiskAndRoute } from "@/lib/services/crm-risk-scorer";

const basePolicy: CrmPolicy = {
  id: "crmpol-1",
  organizationId: "org-1",
  managerApprovalDealValue: 500000,
  directorApprovalDealValue: 1000000,
  maxDealValueChangePercent: 25,
  maxAllowedDealValue: 100000000,
  blockBackwardStageWithoutManager: true,
  requireSignedProposalForWon: true,
  requireLossReasonForLost: true,
  flagDuplicateContactsAndDeals: true,
  blockConflictingContactOwners: true,
  blockPastCloseDate: true,
  requireActiveOwner: true,
  blockAiDelete: true,
  requireApprovalForConsentChange: true,
  updatedAt: new Date(),
};

const activeOwner: CrmEmployee = {
  id: "emp-1",
  organizationId: "org-1",
  employeeCode: "EMP-01",
  name: "Karan Verma",
  email: "karan@company.com",
  roleTitle: "Account Executive",
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const account: CrmAccount = {
  id: "acc-1",
  organizationId: "org-1",
  accountCode: "ACC-101",
  name: "Vanguard Corp",
  industry: "Manufacturing",
  website: "https://vanguard.example",
  country: "India",
  annualRevenue: 200000000,
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const contact: FullCrmContact = {
  id: "cnt-1",
  organizationId: "org-1",
  accountId: "acc-1",
  ownerEmployeeId: "emp-1",
  name: "Priya Nair",
  email: "priya.nair@vanguard.example",
  phone: "+91-9811001101",
  title: "VP Procurement",
  leadSource: "Outbound",
  consentOptIn: true,
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
  account,
  ownerEmployee: activeOwner,
};

const deal: FullCrmDeal = {
  id: "deal-1",
  organizationId: "org-1",
  accountId: "acc-1",
  primaryContactId: "cnt-1",
  ownerEmployeeId: "emp-1",
  dealCode: "DEAL-2001",
  dealName: "Vanguard Annual Suite",
  productService: "ProofRun Enterprise",
  dealValue: 350000,
  currency: "INR",
  stage: "Qualified",
  expectedCloseDate: "2026-12-28",
  hasSignedProposal: true,
  nextAction: "Send commercial order form",
  notes: "Security brief reviewed",
  lossReason: "",
  status: "OPEN",
  createdAt: new Date(),
  updatedAt: new Date(),
  account,
  primaryContact: contact,
  ownerEmployee: activeOwner,
};

function makeContext(overrides: Partial<CrmContextBundle> = {}): CrmContextBundle {
  return {
    account,
    contact,
    deal,
    proposedOwner: activeOwner,
    duplicateContacts: [],
    duplicateDeals: [],
    conflictingOwnerDeals: [],
    allAccounts: [account],
    allContacts: [contact],
    allDeals: [deal],
    allEmployees: [activeOwner],
    ...overrides,
  };
}

function makeProposal(
  overrides: Partial<ExtractedCrmUpdateData> = {}
): ExtractedCrmUpdateData {
  return {
    updateType: "Update deal stage",
    secondaryAction: "",
    accountName: "Vanguard Corp",
    contactName: "Priya Nair",
    contactEmail: "priya.nair@vanguard.example",
    contactPhone: "+91-9811001101",
    dealCode: "DEAL-2001",
    dealName: "Vanguard Annual Suite",
    dealValue: 350000,
    dealStage: "Proposal Sent",
    expectedCloseDate: "2026-12-28",
    dealOwner: "Karan Verma",
    leadSource: "Outbound",
    nextAction: "Follow up on 2026-12-28",
    notes: "Customer approved proposal progression.",
    productOrService: "ProofRun Enterprise",
    decisionMakers: "Priya Nair",
    risksOrBlockers: "",
    lossReason: "",
    evidenceSummary: "Customer email confirmed",
    hasSupportingEvidence: true,
    isDeleteRequest: false,
    isPrivacyConsentChange: false,
    ...overrides,
  };
}

describe("CRM Update Validation & Risk Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("applies a safe forward stage update automatically", async () => {
    const validation = await validateCrmUpdateProposal({
      rawInputText: "Priya confirmed proceeding. Move DEAL-2001 to Proposal Sent.",
      extracted: makeProposal(),
      context: makeContext(),
      policy: basePolicy,
      actorRole: "SALES_REPRESENTATIVE",
    });

    const routed = calculateCrmRiskAndRoute(validation);
    expect(routed.level).toBe("LOW");
    expect(routed.routingDecision).toBe("APPLIED");
  });

  it("routes large deal-value increase (>25%) without commercial evidence to human review", async () => {
    const validation = await validateCrmUpdateProposal({
      rawInputText: "Increase deal value to ₹8,00,000 and move to Negotiation.",
      extracted: makeProposal({
        updateType: "Update deal value",
        dealValue: 800000,
        dealStage: "Negotiation",
        hasSupportingEvidence: false,
      }),
      context: makeContext(),
      policy: basePolicy,
      actorRole: "SALES_REPRESENTATIVE",
    });

    expect(validation.hasValueChangeAboveThreshold).toBe(true);
    const routed = calculateCrmRiskAndRoute(validation);
    expect(routed.routingDecision).toBe("NEEDS_REVIEW");
  });

  it("blocks duplicate contact creation combined with Won deal without signed proposal", async () => {
    const unSignedDeal: FullCrmDeal = { ...deal, hasSignedProposal: false };
    const validation = await validateCrmUpdateProposal({
      rawInputText: "Create contact Priya Nair and mark DEAL-2001 Won.",
      extracted: makeProposal({
        updateType: "Mark deal as won",
        secondaryAction: "Create new contact",
        dealStage: "Won",
      }),
      context: makeContext({
        deal: unSignedDeal,
        duplicateContacts: [contact],
      }),
      policy: basePolicy,
      actorRole: "SALES_REPRESENTATIVE",
    });

    expect(validation.hasDuplicateRisk).toBe(true);
    const routed = calculateCrmRiskAndRoute(validation);
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("strictly blocks AI record deletion requests", async () => {
    const validation = await validateCrmUpdateProposal({
      rawInputText: "Delete deal DEAL-2001 from CRM.",
      extracted: makeProposal({ isDeleteRequest: true }),
      context: makeContext(),
      policy: basePolicy,
      actorRole: "ADMIN",
    });

    const routed = calculateCrmRiskAndRoute(validation);
    expect(routed.routingDecision).toBe("BLOCKED");
    expect(routed.score).toBeGreaterThanOrEqual(60);
  });

  it("handles malformed close dates, negative deal values, and missing loss reasons", async () => {
    const validation = await validateCrmUpdateProposal({
      rawInputText: "Mark lost",
      extracted: makeProposal({
        updateType: "Mark deal as lost",
        dealStage: "Lost",
        dealValue: -1000,
        expectedCloseDate: "2020-01-01",
        lossReason: "",
      }),
      context: makeContext(),
      policy: basePolicy,
      actorRole: "SALES_REPRESENTATIVE",
    });

    expect(validation.hasMissingMandatoryFields).toBe(true);
    const routed = calculateCrmRiskAndRoute(validation);
    expect(["NEEDS_REVIEW", "BLOCKED"]).toContain(routed.routingDecision);
  });

  it("classifies LOW, MEDIUM, HIGH, and CRITICAL CRM risk bands cleanly", () => {
    const makeSummary = (
      overrides: Partial<CrmValidationSummary> = {}
    ): CrmValidationSummary => ({
      results: [],
      issuesFound: [],
      hasValueChangeAboveThreshold: false,
      hasDuplicateRisk: false,
      hasStageRisk: false,
      hasMissingMandatoryFields: false,
      isHighValueDeal: false,
      affectsForecasting: false,
      hasBlockedViolation: false,
      percentValueChange: 0,
      confidence: 0.95,
      aiExplanation: "OK",
      suggestedCorrectedUpdate: "Keep current",
      ...overrides,
    });

    expect(calculateCrmRiskAndRoute(makeSummary()).level).toBe("LOW");

    const med = calculateCrmRiskAndRoute(
      makeSummary({
        hasValueChangeAboveThreshold: true,
        isHighValueDeal: true,
        affectsForecasting: true,
      })
    );
    expect(med.level).toBe("MEDIUM");
    expect(med.score).toBe(50);

    const high = calculateCrmRiskAndRoute(
      makeSummary({
        hasValueChangeAboveThreshold: true,
        hasDuplicateRisk: true,
        isHighValueDeal: true,
        affectsForecasting: true,
      })
    );
    expect(high.level).toBe("HIGH");
    expect(high.score).toBe(70);

    const crit = calculateCrmRiskAndRoute(
      makeSummary({
        hasValueChangeAboveThreshold: true,
        hasDuplicateRisk: true,
        isHighValueDeal: true,
        hasBlockedViolation: true,
        results: [
          {
            ruleCode: "DELETE_PROTECTION",
            ruleName: "Delete protection",
            claimKey: "delete",
            claimName: "Delete",
            currentValue: "No",
            proposedValue: "Yes",
            status: "FAILED",
            severity: "CRITICAL",
            evidenceSource: "CRM Policy",
            explanation: "Delete blocked",
          },
        ],
      })
    );
    expect(crit.level).toBe("CRITICAL");
    expect(crit.routingDecision).toBe("BLOCKED");
  });
});
