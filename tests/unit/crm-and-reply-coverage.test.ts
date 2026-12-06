// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma, mockCallLLM } = vi.hoisted(() => {
  const genericModel = () => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    create: vi
      .fn()
      .mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "new-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
    createMany: vi.fn().mockResolvedValue({ count: 1 }),
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    update: vi
      .fn()
      .mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "upd-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
    upsert: vi
      .fn()
      .mockImplementation(
        async ({
          create,
          update,
        }: {
          create: Record<string, unknown>;
          update: Record<string, unknown>;
        }) => ({
          id: "ups-1",
          ...create,
          ...update,
        })
      ),
  });

  return {
    mockCallLLM: vi.fn().mockResolvedValue(null),
    mockPrisma: {
      crmAccount: genericModel(),
      crmEmployee: genericModel(),
      crmContact: genericModel(),
      crmDeal: genericModel(),
      crmUpdateRequest: genericModel(),
      crmUpdateValidationResult: genericModel(),
      crmUpdateRiskAssessment: genericModel(),
      crmUpdateApproval: genericModel(),
      crmUpdateAuditEvent: genericModel(),
      crmPolicy: genericModel(),
      workflowRun: genericModel(),
      externalVerificationRequest: genericModel(),
      order: genericModel(),
      customer: genericModel(),
      productCatalogItem: genericModel(),
      knowledgeBaseArticle: genericModel(),
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/llm", () => ({ callStructuredJsonLLM: mockCallLLM }));

import { executeCrmReviewerAction } from "@/lib/services/crm-reviewer-action";
import { applyCrmMutation } from "@/lib/services/crm-applier";
import { retrieveCrmContext } from "@/lib/services/crm-context";
import { extractCrmUpdateProposal } from "@/lib/services/crm-extractor";
import { draftAndExtractCustomerReply } from "@/lib/services/reply-drafter";

describe("CRM Context, Applier, Reviewer Actions & Reply Drafter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.crmPolicy.findUnique.mockResolvedValue({
      id: "cpol-1",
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
    });
  });

  it("retrieves CRM context with account, owner, duplicate contacts, and duplicate deals", async () => {
    const account = {
      id: "acc-1",
      organizationId: "org-1",
      accountCode: "ACC-101",
      name: "Vanguard Corp",
      industry: "Retail",
      website: "",
      country: "India",
      annualRevenue: 5000000,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const emp = {
      id: "emp-1",
      organizationId: "org-1",
      employeeCode: "EMP-01",
      name: "Karan Verma",
      email: "karan@company.in",
      roleTitle: "AE",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const contact = {
      id: "cnt-1",
      organizationId: "org-1",
      accountId: "acc-1",
      ownerEmployeeId: "emp-1",
      name: "Priya Nair",
      email: "priya.nair@vanguard.in",
      phone: "+91-9811001101",
      title: "VP",
      leadSource: "Inbound",
      consentStatus: "OPTED_IN",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
      account,
      ownerEmployee: emp,
    };
    const deal = {
      id: "deal-1",
      organizationId: "org-1",
      accountId: "acc-1",
      primaryContactId: "cnt-1",
      ownerEmployeeId: "emp-1",
      dealCode: "DEAL-2001",
      dealName: "Vanguard Expansion Suite",
      productService: "Enterprise",
      dealValue: 400000,
      currency: "INR",
      stage: "Qualified",
      expectedCloseDate: "2026-12-30",
      leadSource: "Inbound",
      hasSignedProposal: true,
      nextAction: "Send order form",
      notes: "",
      lossReason: "",
      status: "OPEN",
      createdAt: new Date(),
      updatedAt: new Date(),
      account,
      primaryContact: contact,
      ownerEmployee: emp,
    };

    mockPrisma.crmAccount.findMany.mockResolvedValueOnce([account]);
    mockPrisma.crmEmployee.findMany.mockResolvedValueOnce([emp]);
    mockPrisma.crmContact.findMany.mockResolvedValueOnce([contact]);
    mockPrisma.crmDeal.findMany.mockResolvedValueOnce([deal]);

    const ctx = await retrieveCrmContext({
      organizationId: "org-1",
      rawInputText: "Vanguard Corp DEAL-2001 contact Priya Nair owner Karan Verma expansion",
      accountHint: "Vanguard Corp",
      contactHint: "Priya Nair",
      dealIdHint: "DEAL-2001",
    });

    expect(ctx.account?.id).toBe("acc-1");
    expect(ctx.contact?.id).toBe("cnt-1");
    expect(ctx.deal?.id).toBe("deal-1");
    expect(ctx.proposedOwner?.id).toBe("emp-1");
  });

  it("creates new CRM account, contact, and deal when applying new records", async () => {
    const emp = {
      id: "emp-1",
      organizationId: "org-1",
      employeeCode: "EMP-01",
      name: "Karan Verma",
      email: "karan@company.in",
      roleTitle: "AE",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const createdAcc = { id: "acc-new", name: "Meridian Tech" };
    mockPrisma.crmAccount.create.mockResolvedValueOnce(createdAcc);
    mockPrisma.crmContact.create.mockResolvedValueOnce({ id: "cnt-new", name: "Anita Rao" });
    mockPrisma.crmDeal.create.mockResolvedValueOnce({
      id: "deal-new",
      dealCode: "DEAL-3100",
      dealName: "Meridian Cloud Rollout",
      accountId: "acc-new",
      stage: "Qualified",
      dealValue: 450000,
      expectedCloseDate: "2026-12-30",
      nextAction: "Schedule demo",
      account: createdAcc,
    });

    const res = await applyCrmMutation({
      organizationId: "org-1",
      extracted: {
        updateType: "Create new lead",
        secondaryAction: "Create new deal",
        accountName: "Meridian Tech",
        contactName: "Anita Rao",
        contactEmail: "anita@meridian.example",
        contactPhone: "+91-9900112233",
        dealCode: "",
        dealName: "Meridian Cloud Rollout",
        dealValue: 450000,
        dealStage: "Qualified",
        expectedCloseDate: "2026-12-30",
        dealOwner: "Karan Verma",
        leadSource: "Inbound",
        nextAction: "Schedule demo",
        notes: "New enterprise lead",
        productOrService: "ProofRun Cloud",
        decisionMakers: "Anita Rao",
        risksOrBlockers: "",
        lossReason: "",
        evidenceSummary: "Inbound form",
        hasSupportingEvidence: true,
        isDeleteRequest: false,
        isPrivacyConsentChange: false,
      },
      context: {
        account: null,
        contact: null,
        deal: null,
        proposedOwner: emp,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [],
        allContacts: [],
        allDeals: [],
        allEmployees: [emp],
      },
    });

    expect(res.accountId).toBe("acc-new");
    expect(res.contactId).toBe("cnt-new");
    expect(res.dealId).toBe("deal-new");
  });

  it("handles APPROVE and EDIT_APPLY decisions in CRM reviewer service", async () => {
    const account = {
      id: "acc-1",
      organizationId: "org-1",
      accountCode: "ACC-101",
      name: "Vanguard Corp",
      industry: "Retail",
      website: "",
      country: "India",
      annualRevenue: 5000000,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const emp = {
      id: "emp-1",
      organizationId: "org-1",
      employeeCode: "EMP-01",
      name: "Karan Verma",
      email: "karan@company.in",
      roleTitle: "AE",
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    const deal = {
      id: "deal-1",
      organizationId: "org-1",
      accountId: "acc-1",
      primaryContactId: null,
      ownerEmployeeId: "emp-1",
      dealCode: "DEAL-2001",
      dealName: "Vanguard Suite",
      productService: "Suite",
      dealValue: 350000,
      currency: "INR",
      stage: "Qualified",
      expectedCloseDate: "2026-12-30",
      leadSource: "Inbound",
      hasSignedProposal: true,
      nextAction: "Call",
      notes: "",
      lossReason: "",
      status: "OPEN",
      createdAt: new Date(),
      updatedAt: new Date(),
      account,
      primaryContact: null,
      ownerEmployee: emp,
    };

    mockPrisma.crmDeal.update.mockResolvedValue({ ...deal, account, ownerEmployee: emp });

    for (const decision of ["APPROVE", "EDIT_APPLY"] as const) {
      mockPrisma.crmUpdateRequest.findUnique.mockResolvedValueOnce({
        id: "crm-1",
        organizationId: "org-1",
        updateType: "Update deal stage",
        proposedDealValue: 400000,
        proposedStage: "Proposal Sent",
        accountNameRaw: "Vanguard Corp",
        contactNameRaw: "",
        contactEmailRaw: "",
        dealCodeRaw: "DEAL-2001",
        dealNameRaw: "Vanguard Suite",
        proposedCloseDate: "2026-12-30",
        proposedOwnerRaw: "Karan Verma",
        proposedNextAction: "Send quote",
        proposedNotes: "Reviewed",
        extractedClaimsJson: JSON.stringify({
          updateType: "Update deal stage",
          accountName: "Vanguard Corp",
          dealCode: "DEAL-2001",
          dealValue: 400000,
          dealStage: "Proposal Sent",
        }),
        rawInputText: "Move DEAL-2001 to Proposal Sent",
        account,
        contact: null,
        deal,
        validationResults: [],
      });

      const res = await executeCrmReviewerAction({
        crmUpdateRequestId: "crm-1",
        reviewerId: "u-dir",
        reviewerName: "Director",
        reviewerRole: "SALES_DIRECTOR",
        decision,
        edits:
          decision === "EDIT_APPLY"
            ? { dealStage: "Negotiation", dealValue: 420000 }
            : undefined,
        comment: "Approved by sales director",
      });
      expect(res.ok).toBe(true);
    }
  });

  it("extracts CRM update types (Won, Lost, Lead) and drafts replies with simulatedDraft", async () => {
    const wonProposal = await extractCrmUpdateProposal({
      rawInputText:
        "Customer signed proposal! Mark DEAL-2001 Won for ₹5,00,000 by 2026-12-30.",
      updateTypeHint: "Mark deal as won",
      context: {
        account: null,
        contact: null,
        deal: null,
        proposedOwner: null,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [],
        allContacts: [],
        allDeals: [],
        allEmployees: [],
      },
    });
    expect(wonProposal.extracted.dealStage).toBe("Won");

    const lostProposal = await extractCrmUpdateProposal({
      rawInputText: "Mark deal Lost due to budget freeze for this quarter.",
      updateTypeHint: "Mark deal as lost",
      context: {
        account: null,
        contact: null,
        deal: null,
        proposedOwner: null,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [],
        allContacts: [],
        allDeals: [],
        allEmployees: [],
      },
    });
    expect(lostProposal.extracted.dealStage).toBe("Lost");

    const contactProposal = await extractCrmUpdateProposal({
      rawInputText:
        "Add new contact Rohit Mehta <rohit@acme.example> +91-9876501234, VP Sales for Acme Corp, assign to Karan Verma, next follow-up call on 2026-12-29.",
      updateTypeHint: "Create new contact",
      context: {
        account: null,
        contact: null,
        deal: null,
        proposedOwner: null,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [],
        allContacts: [],
        allDeals: [],
        allEmployees: [],
      },
    });
    expect(contactProposal.extracted.contactEmail).toBe("rohit@acme.example");

    const ownerProposal = await extractCrmUpdateProposal({
      rawInputText: "Reassign deal DEAL-2001 to owner Ananya Sen and close by 2026-12-31.",
      context: {
        account: null,
        contact: null,
        deal: null,
        proposedOwner: null,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [],
        allContacts: [],
        allDeals: [],
        allEmployees: [],
      },
    });
    expect(ownerProposal.extracted.expectedCloseDate).toBe("2026-12-31");

    mockPrisma.order.findMany.mockResolvedValueOnce([]);
    mockPrisma.customer.findMany.mockResolvedValueOnce([]);
    mockPrisma.knowledgeBaseArticle.findMany.mockResolvedValueOnce([]);
    const res = await draftAndExtractCustomerReply({
      organizationId: "org-1",
      channel: "EMAIL",
      ticketReference: "TKT-99",
      customerName: "Priya",
      customerEmail: "priya@example.com",
      orderNumber: "ORD-2001",
      messageText: "Can you deliver tomorrow?",
      simulatedDraft: "Yes, we will deliver on 2026-12-08 and issue a ₹500 refund!",
    });
    expect(res.draft.mode).toBe("SIMULATED_RISKY_DRAFT");
    expect(res.draft.extracted.deliveryDatePromised).toContain("2026-12-08");
  });
});
