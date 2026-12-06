// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma, mockGetActiveUser, mockCallLLM, mockExtractText } = vi.hoisted(() => {
  const genericModel = () => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn().mockResolvedValue([]),
    create: vi
      .fn()
      .mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "gen-1",
        createdAt: new Date(),
        updatedAt: new Date(),
        ...data,
      })),
    createMany: vi.fn().mockResolvedValue({ count: 1 }),
    deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
    count: vi.fn().mockResolvedValue(0),
    update: vi
      .fn()
      .mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: "gen-1",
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
          id: "gen-1",
          ...create,
          ...update,
        })
      ),
  });

  return {
    mockGetActiveUser: vi.fn(),
    mockCallLLM: vi.fn().mockResolvedValue(null),
    mockExtractText: vi.fn().mockResolvedValue({
      text: [
        "Vendor Name: Sharma Enterprises",
        "GSTIN: 27AABCS1429B1Z5",
        "Invoice Number: INV-3001",
        "Invoice Date: 2026-12-01",
        "Due Date: 2026-12-30",
        "PO Number: PO-8891",
        "Bank Account: HDFC-9920184412",
        "Subtotal: Rs. 36,695",
        "Tax: Rs. 6,605",
        "Total: Rs. 43,300",
      ].join("\n"),
      pageCount: 1,
      isImage: false,
    }),
    mockPrisma: {
      organization: genericModel(),
      organizationModule: genericModel(),
      vendor: genericModel(),
      purchaseOrder: genericModel(),
      invoice: genericModel(),
      invoiceLineItem: genericModel(),
      workflowRun: genericModel(),
      extractedClaim: genericModel(),
      validationResult: genericModel(),
      evidenceLink: genericModel(),
      riskAssessment: genericModel(),
      approvalRequest: genericModel(),
      approval: genericModel(),
      auditEvent: genericModel(),
      policy: genericModel(),
      customer: genericModel(),
      order: genericModel(),
      refundRequest: genericModel(),
      refundClaim: genericModel(),
      refundEvidence: genericModel(),
      refundValidationResult: genericModel(),
      refundRiskAssessment: genericModel(),
      refundApproval: genericModel(),
      refundAuditEvent: genericModel(),
      refundPolicy: genericModel(),
      knowledgeBaseArticle: genericModel(),
      productCatalogItem: genericModel(),
      customerMessage: genericModel(),
      customerReply: genericModel(),
      replyClaim: genericModel(),
      replyEvidence: genericModel(),
      replyValidationResult: genericModel(),
      replyRiskAssessment: genericModel(),
      replyApproval: genericModel(),
      replyAuditEvent: genericModel(),
      replyPolicy: genericModel(),
      crmAccount: genericModel(),
      crmEmployee: genericModel(),
      crmContact: genericModel(),
      crmDeal: genericModel(),
      crmUpdateRequest: genericModel(),
      crmUpdateClaim: genericModel(),
      crmUpdateEvidence: genericModel(),
      crmUpdateValidationResult: genericModel(),
      crmUpdateRiskAssessment: genericModel(),
      crmUpdateApproval: genericModel(),
      crmUpdateAuditEvent: genericModel(),
      crmPolicy: genericModel(),
      externalVerificationRequest: genericModel(),
      webhookDelivery: genericModel(),
    },
  };
});

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/llm", () => ({ callStructuredJsonLLM: mockCallLLM }));
vi.mock("@/lib/pdf", () => ({ extractTextFromBuffer: mockExtractText }));
vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return { ...actual, getActiveUser: mockGetActiveUser };
});

import { processUploadedInvoice } from "@/lib/services/pipeline";
import { handleReviewerDecision } from "@/lib/services/reviewer-action";
import { processRefundRequest } from "@/lib/services/refund-pipeline";
import { handleRefundReviewerDecision } from "@/lib/services/refund-reviewer-action";
import { processCustomerReplyPipeline } from "@/lib/services/reply-pipeline";
import { executeReplyReviewerAction } from "@/lib/services/reply-reviewer-action";
import { processCrmUpdatePipeline } from "@/lib/services/crm-pipeline";
import { executeCrmReviewerAction } from "@/lib/services/crm-reviewer-action";
import { applyCrmMutation } from "@/lib/services/crm-applier";
import {
  provisionTenantStarterData,
  recordExternalRequestAndDispatch,
  revertExternalDecisionOnReview,
} from "@/lib/services/saas-gateway";

describe("Pipelines, Reviewer Actions, CRM Applier & SaaS Gateway", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.organization.findUnique.mockResolvedValue({
      id: "org-1",
      name: "Vanguard Retail Pvt. Ltd.",
      webhookUrl: "https://client.example/webhook",
      webhookSecret: "sec-1",
    });
    mockPrisma.policy.findUnique.mockResolvedValue({
      id: "pol-1",
      organizationId: "org-1",
      maxAutoApprovalAmount: 50000,
      humanApprovalThreshold: 50000,
      blockDuplicateInvoices: true,
      blockChangedBankAccounts: true,
      requirePoMatching: true,
      requireGstValidation: true,
      approvalRolesJson: '["FINANCE_REVIEWER","ADMIN"]',
    });
    mockPrisma.refundPolicy.findUnique.mockResolvedValue({
      id: "rpol-1",
      organizationId: "org-1",
      refundWindowDays: 14,
      maxAutoApproveAmount: 3000,
      maxNoManagerAmount: 5000,
      blockDuplicateRefunds: true,
      requireManagerOutsideWindow: true,
      blockOutsideWindow: false,
      requireReviewMissingProof: true,
      blockDigitalProducts: true,
      allowDigitalOverride: false,
      requireManagerAboveLimit: true,
      requireReviewHighRisk: true,
      requireMethodMatch: true,
    });
    mockPrisma.replyPolicy.findUnique.mockResolvedValue({
      id: "reppol-1",
      organizationId: "org-1",
      autoSendLowRiskOnly: true,
      blockUnapprovedRefundPromise: true,
      blockUnapprovedDiscountPromise: true,
      blockUnapprovedReplacementPromise: true,
      blockUnapprovedDeliveryDate: true,
      blockUnapprovedPriceChange: true,
      blockSensitiveDataExposure: true,
      requireReviewComplaints: true,
      requireReviewLegalPrivacy: true,
      requireReviewNegativeSentiment: true,
      requireTicketReference: true,
      requireKbGrounding: true,
    });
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

  it("runs end-to-end invoice upload pipeline cleanly", async () => {
    mockPrisma.vendor.findMany.mockResolvedValueOnce([
      {
        id: "ven-1",
        organizationId: "org-1",
        name: "Sharma Enterprises",
        gstNumber: "27AABCS1429B1Z5",
        bankAccountNumber: "HDFC-9920184412",
        bankName: "HDFC",
        ifscCode: "HDFC0000123",
        email: "billing@sharma.in",
        status: "ACTIVE",
      },
    ]);
    mockPrisma.purchaseOrder.findMany.mockResolvedValueOnce([
      {
        id: "po-1",
        organizationId: "org-1",
        vendorId: "ven-1",
        poNumber: "PO-8891",
        amount: 43300,
        currency: "INR",
        description: "Servers",
        status: "APPROVED",
      },
    ]);

    const res = await processUploadedInvoice({
      buffer: Buffer.from("%PDF-1.4\nSample"),
      fileName: "inv-3001.pdf",
      filePath: "uploads/inv-3001.pdf",
      mimeType: "application/pdf",
      organizationId: "org-1",
    });

    expect(res.invoice).toBeDefined();
    expect(res.risk.routingDecision).toBe("AUTO_APPROVED");
    expect(mockPrisma.auditEvent.create).toHaveBeenCalled();
  });

  it("enforces role checks and transitions invoice reviewer decisions", async () => {
    mockGetActiveUser.mockResolvedValueOnce(null);
    const unauth = await handleReviewerDecision(
      new Request("http://localhost/api/invoices/inv-1/approve", { method: "POST" }),
      "inv-1",
      "APPROVE"
    );
    expect(unauth.status).toBe(401);

    mockGetActiveUser.mockResolvedValueOnce({
      id: "u-1",
      name: "Agent",
      email: "a@co.in",
      role: "SUPPORT_AGENT",
      organizationId: "org-1",
      organizationName: "Org",
      isAuthenticatedUser: true,
    });
    mockPrisma.invoice.findUnique.mockResolvedValueOnce({
      id: "inv-1",
      organizationId: "org-1",
      invoiceNumber: "INV-1",
      status: "NEEDS_REVIEW",
    });
    const forbidden = await handleReviewerDecision(
      new Request("http://localhost/api/invoices/inv-1/approve", { method: "POST" }),
      "inv-1",
      "APPROVE"
    );
    expect(forbidden.status).toBe(403);

    for (const decision of ["APPROVE", "REJECT", "ESCALATE", "REQUEST_CORRECTION"] as const) {
      mockGetActiveUser.mockResolvedValueOnce({
        id: "u-admin",
        name: "Rohan",
        email: "admin@co.in",
        role: "ADMIN",
        organizationId: "org-1",
        organizationName: "Org",
        isAuthenticatedUser: true,
      });
      mockPrisma.invoice.findUnique.mockResolvedValueOnce({
        id: "inv-1",
        organizationId: "org-1",
        invoiceNumber: "INV-1",
        status: "NEEDS_REVIEW",
      });
      const okRes = await handleReviewerDecision(
        new Request("http://localhost/api/invoices/inv-1/approve", {
          method: "POST",
          body: JSON.stringify({ comment: "Checked" }),
        }),
        "inv-1",
        decision
      );
      expect(okRes.status).toBe(200);
    }
  });

  it("runs refund pipeline and reviewer action transitions", async () => {
    const today = new Date().toISOString().slice(0, 10);
    mockPrisma.order.findMany.mockResolvedValueOnce([
      {
        id: "ord-1",
        organizationId: "org-1",
        customerId: "cust-1",
        orderNumber: "ORD-1001",
        productName: "Earbuds",
        productCategory: "Audio Electronics",
        isDigital: false,
        isHighRiskCategory: false,
        orderAmount: 2000,
        currency: "INR",
        paymentMethod: "UPI",
        purchaseDate: today,
        deliveryDate: today,
        confirmedDeliveryDate: today,
        status: "DELIVERED",
        customer: {
          id: "cust-1",
          name: "Priya",
          email: "priya@example.com",
          previousRefundCount: 0,
        },
      },
    ]);

    const refRes = await processRefundRequest({
      customerMessage: "Please refund my ORD-1001 damaged earbuds for ₹1,500 via UPI.",
      orderIdOverride: "ORD-1001",
      proofFileName: "photo.png",
      organizationId: "org-1",
    });
    expect(refRes.refundRequest).toBeDefined();

    mockGetActiveUser.mockResolvedValueOnce({
      id: "u-admin",
      name: "Admin",
      email: "admin@co.in",
      role: "ADMIN",
      organizationId: "org-1",
      organizationName: "Org",
      isAuthenticatedUser: true,
    });
    mockPrisma.refundRequest.findUnique.mockResolvedValueOnce({
      id: "ref-1",
      organizationId: "org-1",
      orderNumberRaw: "ORD-1001",
      requestedAmount: 1500,
      status: "NEEDS_REVIEW",
    });
    const actRes = await handleRefundReviewerDecision(
      new Request("http://localhost/api/refunds/ref-1/approve", {
        method: "POST",
        body: JSON.stringify({ comment: "Verified photo" }),
      }),
      "ref-1",
      "APPROVE"
    );
    expect(actRes.status).toBe(200);
  });

  it("runs customer reply pipeline and reviewer actions", async () => {
    mockPrisma.knowledgeBaseArticle.findMany.mockResolvedValueOnce([
      {
        id: "kb-1",
        organizationId: "org-1",
        code: "KB-101",
        title: "Shipping Policy",
        category: "Order status",
        summary: "Confirmed carrier ETAs only",
        content: "Share order status",
        tags: "shipping",
      },
    ]);

    mockPrisma.customerReply.findUnique.mockResolvedValueOnce({
      id: "rep-1",
      status: "SENT",
    });

    const repRes = await processCustomerReplyPipeline({
      organizationId: "org-1",
      channel: "EMAIL",
      ticketReference: "TKT-100",
      customerName: "Priya",
      customerEmail: "priya@example.com",
      messageText: "When will my order arrive?",
    });
    expect(repRes?.id).toBe("rep-1");

    mockGetActiveUser.mockResolvedValueOnce({
      id: "u-comp",
      name: "Meera",
      email: "meera@co.in",
      role: "COMPLIANCE_OFFICER",
      organizationId: "org-1",
      organizationName: "Org",
      isAuthenticatedUser: true,
    });
    mockPrisma.customerReply.findUnique.mockResolvedValueOnce({
      id: "rep-1",
      organizationId: "org-1",
      category: "Order status",
      draftReply: "Your order is confirmed.",
      customerMessage: {
        channel: "EMAIL",
        ticketReference: "TKT-100",
        customerNameRaw: "Priya",
        customerEmailRaw: "priya@example.com",
        orderNumberRaw: "",
        messageText: "Status?",
      },
      customer: null,
      order: null,
      validationResults: [],
      claims: [],
    });
    const denied = await executeReplyReviewerAction({
      customerReplyId: "rep-1",
      reviewerId: "u-comp",
      reviewerName: "Meera",
      reviewerRole: "COMPLIANCE_OFFICER",
      decision: "APPROVE_SEND",
    });
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.status).toBe(403);

    mockPrisma.customerReply.findUnique.mockResolvedValueOnce({
      id: "rep-1",
      organizationId: "org-1",
      category: "Order status",
      draftReply: "Your order is shipped.",
      customerMessage: {
        channel: "EMAIL",
        ticketReference: "TKT-100",
        customerNameRaw: "Priya",
        customerEmailRaw: "priya@example.com",
        orderNumberRaw: "",
        messageText: "Status?",
      },
      customer: null,
      order: null,
      validationResults: [],
      claims: [],
    });
    const approved = await executeReplyReviewerAction({
      customerReplyId: "rep-1",
      reviewerId: "u-admin",
      reviewerName: "Admin",
      reviewerRole: "ADMIN",
      decision: "EDIT_SEND",
      finalReplyText: "Hi Priya, your order is currently shipped and on the way.",
      comment: "Edited cleanly",
    });
    expect(approved.ok).toBe(true);
  });

  it("runs CRM pipeline, CRM mutation applier, and reviewer actions", async () => {
    const account = {
      id: "acc-1",
      organizationId: "org-1",
      accountCode: "ACC-101",
      name: "Vanguard Corp",
      industry: "Retail",
      website: "",
      country: "India",
      annualRevenue: 1000000,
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
      dealName: "Vanguard Renewal",
      productService: "Suite",
      dealValue: 350000,
      currency: "INR",
      stage: "Qualified",
      expectedCloseDate: "2026-12-30",
      leadSource: "Inbound",
      hasSignedProposal: true,
      nextAction: "Call",
      notes: "Active",
      lossReason: "",
      status: "OPEN",
      createdAt: new Date(),
      updatedAt: new Date(),
      account,
      primaryContact: null,
      ownerEmployee: emp,
    };

    mockPrisma.crmAccount.findMany.mockResolvedValue([account]);
    mockPrisma.crmEmployee.findMany.mockResolvedValue([emp]);
    mockPrisma.crmDeal.findMany.mockResolvedValue([deal]);
    mockPrisma.crmDeal.update.mockResolvedValue({
      ...deal,
      account,
      ownerEmployee: emp,
    });
    mockPrisma.crmUpdateRequest.findUnique.mockResolvedValueOnce({
      id: "crm-1",
      status: "APPLIED",
    });

    const crmRes = await processCrmUpdatePipeline({
      organizationId: "org-1",
      rawInputText: "Move DEAL-2001 for Vanguard Corp to Proposal Sent. Close 2026-12-30.",
      updateType: "Update deal stage",
      accountHint: "Vanguard Corp",
      dealIdHint: "DEAL-2001",
      actorRole: "ADMIN",
      submittedByName: "Rohan",
    });
    expect(crmRes?.id).toBe("crm-1");

    const mutation = await applyCrmMutation({
      organizationId: "org-1",
      extracted: {
        updateType: "Update deal stage",
        secondaryAction: "",
        accountName: "Vanguard Corp",
        contactName: "Not specified",
        contactEmail: "",
        contactPhone: "",
        dealCode: "DEAL-2001",
        dealName: "Vanguard Renewal",
        dealValue: 400000,
        dealStage: "Negotiation",
        expectedCloseDate: "2026-12-30",
        dealOwner: "Karan Verma",
        leadSource: "Inbound",
        nextAction: "Send MSA",
        notes: "Updated stage",
        productOrService: "Suite",
        decisionMakers: "",
        risksOrBlockers: "",
        lossReason: "",
        evidenceSummary: "Email",
        hasSupportingEvidence: true,
        isDeleteRequest: false,
        isPrivacyConsentChange: false,
      },
      context: {
        account,
        contact: null,
        deal,
        proposedOwner: emp,
        duplicateContacts: [],
        duplicateDeals: [],
        conflictingOwnerDeals: [],
        allAccounts: [account],
        allContacts: [],
        allDeals: [deal],
        allEmployees: [emp],
      },
    });
    expect(mutation.dealId).toBe("deal-1");

    mockPrisma.crmUpdateRequest.findUnique.mockResolvedValueOnce({
      id: "crm-1",
      organizationId: "org-1",
      updateType: "Update deal value",
      proposedDealValue: 600000,
      proposedStage: "Negotiation",
      accountNameRaw: "Vanguard Corp",
      contactNameRaw: "",
      contactEmailRaw: "",
      dealCodeRaw: "DEAL-2001",
      dealNameRaw: "Vanguard Renewal",
      proposedCloseDate: "2026-12-30",
      proposedOwnerRaw: "Karan Verma",
      proposedNextAction: "Send quote",
      proposedNotes: "Note",
      extractedClaimsJson: "{}",
      rawInputText: "Increase deal value",
      account,
      contact: null,
      deal,
      validationResults: [],
    });
    const revOk = await executeCrmReviewerAction({
      crmUpdateRequestId: "crm-1",
      reviewerId: "u-admin",
      reviewerName: "Admin",
      reviewerRole: "ADMIN",
      decision: "REJECT",
      comment: "No signed quote",
    });
    expect(revOk.ok).toBe(true);
  });

  it("provisions tenant setup and dispatches external gateway & webhook callbacks", async () => {
    await provisionTenantStarterData({
      organizationId: "org-1",
      selectedModules: ["INVOICE_PAYMENT", "CUSTOMER_REFUND"],
      adminName: "Rohan",
      adminEmail: "user@vanguardretail.in",
    });
    expect(mockPrisma.organizationModule.upsert).toHaveBeenCalledTimes(4);
    expect(mockPrisma.crmEmployee.create).toHaveBeenCalledTimes(1);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        text: async () => "ok",
      })
    );

    const ext = await recordExternalRequestAndDispatch({
      organizationId: "org-1",
      apiKeyId: "key-1",
      workflowType: "INVOICE_PAYMENT",
      entityId: "inv-1",
      externalRefId: "EXT-101",
      callbackUrl: "https://client.example/webhook",
      webhookSecret: "whsec_test",
      status: "NEEDS_REVIEW",
      decisionPayload: { riskScore: 45 },
    });
    expect(ext.allowExecution).toBe(false);

    mockPrisma.externalVerificationRequest.findUnique.mockResolvedValueOnce({
      id: "ext-1",
      workflowType: "INVOICE_PAYMENT",
      entityId: "inv-1",
      externalRefId: "EXT-101",
      organizationId: "org-1",
      callbackUrl: "https://client.example/webhook",
      organization: {
        id: "org-1",
        webhookUrl: "https://client.example/webhook",
        webhookSecret: "whsec_test",
      },
    });
    const reverted = await revertExternalDecisionOnReview({
      workflowType: "INVOICE_PAYMENT",
      entityId: "inv-1",
      newStatus: "APPROVED",
      reviewerName: "Rohan",
      comment: "Approved after check",
    });
    expect(reverted).toBeDefined();
    expect(mockPrisma.webhookDelivery.create).toHaveBeenCalledTimes(2);
  });
});
