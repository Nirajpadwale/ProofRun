// @vitest-environment node
import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    invoice: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn(), findMany: vi.fn() },
    approvalRequest: {
      findFirst: vi.fn().mockResolvedValue(null),
      create: vi.fn().mockResolvedValue({ id: "ar-1" }),
      update: vi.fn(),
    },
    policy: { findUnique: vi.fn().mockResolvedValue(null) },
    refundRequest: { findUnique: vi.fn(), update: vi.fn() },
    refundPolicy: { findUnique: vi.fn().mockResolvedValue(null) },
    customerReply: { findUnique: vi.fn(), update: vi.fn() },
    replyPolicy: {
      findUnique: vi.fn().mockResolvedValue({
        blockUnapprovedDeliveryDate: true,
        blockUnapprovedRefundPromise: true,
        blockUnapprovedDiscountPromise: true,
        blockUnapprovedReplacementPromise: true,
        blockSensitiveDataLeak: true,
        blockRestrictedAdvice: true,
        autoSendLowRiskOnly: true,
        requireReviewComplaints: true,
        requireReviewLegalPrivacy: true,
        requireReviewNegativeSentiment: true,
      }),
    },
    externalVerificationRequest: {
      findFirst: vi.fn().mockResolvedValue(null),
      findUnique: vi.fn().mockResolvedValue(null),
    },
    auditEvent: { create: vi.fn() },
    refundAuditEvent: { create: vi.fn() },
    replyAuditEvent: { create: vi.fn() },
    approval: { create: vi.fn() },
    refundApproval: { create: vi.fn() },
    replyApproval: { create: vi.fn() },
    customerMessage: { create: vi.fn() },
    workflowRun: { updateMany: vi.fn() },
    crmAccount: { findMany: vi.fn() },
    crmContact: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    crmDeal: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    crmEmployee: { findMany: vi.fn() },
    order: { findMany: vi.fn(), findFirst: vi.fn() },
    customer: { findMany: vi.fn(), findFirst: vi.fn() },
    productCatalogItem: { findMany: vi.fn() },
    knowledgeBaseArticle: { findMany: vi.fn() },
  },
}));

vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth")>("@/lib/auth");
  return {
    ...actual,
    getActiveUser: vi.fn().mockResolvedValue({
      id: "u1",
      name: "Admin User",
      email: "admin@test.example",
      role: "ADMIN",
      organizationId: "org-1",
      organizationName: "Test Org",
      isAuthenticatedUser: true,
    }),
  };
});

import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { clearCache, getCachedOrCompute, invalidateOrgDashboardCache } from "@/lib/cache";
import { paginateItems, parsePaginationParams } from "@/lib/shared/pagination";
import { clampRiskScore, deriveRiskLevel } from "@/lib/shared/risk";
import { sanitizeUploadFilename } from "@/lib/shared/constants";
import {
  jsonError,
  authRequiredResponse,
  forbiddenResponse,
  rateLimitedResponse,
} from "@/lib/shared/api-response";
import { mockExtractInvoice } from "@/lib/services/mock-extractor";
import { inferProductCategory, mockExtractRefund } from "@/lib/services/refund-mock-extractor";
import { extractRefundWithAI } from "@/lib/services/refund-extractor";
import {
  draftAndExtractCustomerReply,
  detectSentiment,
  normalizeReplyCategory,
} from "@/lib/services/reply-drafter";
import { retrieveCrmContext } from "@/lib/services/crm-context";
import { applyCrmMutation } from "@/lib/services/crm-applier";
import { handleReviewerDecision } from "@/lib/services/reviewer-action";
import { handleRefundReviewerDecision } from "@/lib/services/refund-reviewer-action";
import { executeReplyReviewerAction } from "@/lib/services/reply-reviewer-action";

describe("Deep Unit Coverage — Shared Utilities, Cache, Rate Limiter & Pipelines", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearCache();
  });

  it("covers shared helpers: risk, pagination, upload constants, api-response, rate-limit, and cache", async () => {
    expect(clampRiskScore(140)).toBe(100);
    expect(clampRiskScore(-10)).toBe(0);
    expect(clampRiskScore(Number.NaN)).toBe(0);
    expect(deriveRiskLevel(90)).toBe("CRITICAL");
    expect(deriveRiskLevel(65)).toBe("HIGH");
    expect(deriveRiskLevel(35)).toBe("MEDIUM");
    expect(deriveRiskLevel(10)).toBe("LOW");

    const parsedParams = parsePaginationParams(new URLSearchParams("page=2&limit=500"));
    expect(parsedParams).toEqual({ page: 2, limit: 100 });
    const paginated = paginateItems([1, 2, 3, 4, 5], 2, 2);
    expect(paginated.items).toEqual([3, 4]);
    expect(paginated.pagination.totalPages).toBe(3);

    expect(sanitizeUploadFilename("../../bad file?.pdf")).toBe("bad_file_.pdf");
    expect(jsonError("Bad", 400).status).toBe(400);
    expect(authRequiredResponse().status).toBe(401);
    expect(forbiddenResponse().status).toBe(403);
    expect(rateLimitedResponse(5).headers.get("Retry-After")).toBe("5");

    const req = new Request("https://x.test", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    expect(getClientIp(req)).toBe("1.2.3.4");

    const rl = checkRateLimit("test:bucket", 2, 60_000);
    expect(rl.allowed).toBe(true);

    let computeCount = 0;
    await getCachedOrCompute("dashboard:org-1:inv", async () => ++computeCount);
    invalidateOrgDashboardCache("org-1");
    await getCachedOrCompute("dashboard:org-1:inv", async () => ++computeCount);
    expect(computeCount).toBe(2);
  });

  it("covers mock-extractor branches across safe, over-PO, fraudulent, and free-text invoices", () => {
    const safe = mockExtractInvoice("", "inv-3001-safe.pdf");
    expect(safe.invoiceNumber).toBe("INV-3001");
    expect(safe.totalAmount).toBe(43300);

    const risky = mockExtractInvoice("", "inv-3002-incorrect.pdf");
    expect(risky.invoiceNumber).toBe("INV-3002");
    expect(risky.totalAmount).toBe(48300);

    const fraud = mockExtractInvoice("", "inv-2041-fraudulent.pdf");
    expect(fraud.invoiceNumber).toBe("INV-2041");
    expect(fraud.bankAccountNumber).toBe("ICICI-7781009943");

    const parsedText = mockExtractInvoice(
      [
        "Vendor Name: Alpha Metals Ltd",
        "GSTIN: 27AABCA1234B1Z5",
        "Invoice Number: INV-9912",
        "Invoice Date: 2026-12-01",
        "Due Date: 2026-12-20",
        "PO Number: PO-1234",
        "Bank Account: SBI-11223344",
        "Subtotal: Rs. 21,186",
        "Tax Amount: Rs. 3,814",
        "Total Amount: Rs. 25,000",
      ].join("\n"),
      "custom.pdf"
    );
    expect(parsedText.vendorName).toContain("Alpha Metals");
    expect(parsedText.invoiceNumber).toBe("INV-9912");
    expect(parsedText.totalAmount).toBe(25000);
  });

  it("covers refund-extractor & refund-mock-extractor branches", async () => {
    expect(inferProductCategory("Digital software license key")).toBe("Digital Software");
    expect(inferProductCategory("Wireless Earbuds")).toBe("Audio Electronics");

    const mockDamaged = mockExtractRefund({
      customerMessage:
        "ORD-1001 earbuds damaged, photo proof attached. Please refund ₹1,800 via UPI.",
      orderIdOverride: "ORD-1001",
    });
    expect(mockDamaged.orderId).toBe("ORD-1001");

    const mockLate = mockExtractRefund({
      customerMessage: "ORD-1004 wrong item received, refund ₹3,200.",
    });
    expect(mockLate.orderId).toBe("ORD-1004");

    const extracted = await extractRefundWithAI({
      customerMessage:
        "Requesting ₹2,499 refund for defective Smartwatch ORD-1002 paid by Credit Card.",
      customerNameOverride: "Meera Nair",
      customerEmailOverride: "meera@example.com",
      orderIdOverride: "ORD-1002",
      requestedAmountOverride: 2499,
      proofFileName: "photo.png",
    });
    expect(extracted.data.requestedAmount).toBe(2499);
    expect(extracted.data.orderId).toBe("ORD-1002");
  });

  it("covers reply-drafter category normalization, sentiment, KB drafting & PII/promise enrichment", async () => {
    expect(normalizeReplyCategory("", "Delete my personal data GDPR")).toBe(
      "Data-privacy request"
    );
    expect(normalizeReplyCategory("", "My lawyer will contact consumer forum")).toBe(
      "Legal or regulatory question"
    );
    expect(normalizeReplyCategory("", "My order is stuck and late")).toBe("Delivery delay");
    expect(normalizeReplyCategory("", "Locked out of login 2FA")).toBe("Account access");
    expect(normalizeReplyCategory("", "Bluetooth pair error")).toBe("Technical support");
    expect(normalizeReplyCategory("", "Battery warranty spec?")).toBe("Product information");
    expect(detectSentiment("This is unacceptable, I am furious!")).toBe("Angry");
    expect(detectSentiment("Please check asap urgent")).toBe("Urgent");
    expect(detectSentiment("Thank you so much, appreciate the help!")).toBe("Positive");

    mockPrisma.order.findFirst.mockResolvedValue({
      id: "ord-1",
      organizationId: "org-1",
      orderNumber: "ORD-2001",
      productName: "AeroPods Pro",
      productCategory: "Audio",
      orderAmount: 2499,
      status: "SHIPPED",
      purchaseDate: "2026-12-01",
      deliveryDate: "",
      confirmedDeliveryDate: "2026-12-12",
      customerId: "cust-1",
      customer: {
        id: "cust-1",
        name: "Priya",
        email: "priya@e2e.test",
        phone: "+91-9999999999",
      },
      refundRequests: [],
    });
    mockPrisma.customer.findMany.mockResolvedValue([
      { id: "cust-1", name: "Priya", email: "priya@e2e.test", phone: "+91-9999999999" },
      {
        id: "cust-2",
        name: "Rohan Das",
        email: "rohan.secret@other.test",
        phone: "+91-8888777766",
      },
    ]);
    mockPrisma.order.findMany.mockResolvedValue([
      { orderNumber: "ORD-9999", customerId: "cust-2" },
    ]);
    mockPrisma.productCatalogItem.findMany.mockResolvedValue([]);
    mockPrisma.knowledgeBaseArticle.findMany.mockResolvedValue([
      {
        code: "KB-1",
        title: "Shipping Policy",
        category: "Order status",
        content: "ETA only from Order DB",
        tags: "shipping,order",
      },
    ]);

    const leaked = await draftAndExtractCustomerReply({
      organizationId: "org-1",
      channel: "EMAIL",
      ticketReference: "TKT-LEAK",
      customerName: "Priya",
      customerEmail: "priya@e2e.test",
      orderNumber: "ORD-2001",
      messageText: "Hi where is ORD-2001?",
      simulatedDraft:
        "Hi, we will offer 25% discount and we will immediately ship a free replacement to rohan.secret@other.test!",
    });
    expect(leaked.draft.extracted.discountPromised).toBeTruthy();
    expect(leaked.draft.extracted.replacementPromised).toBeTruthy();
    expect(leaked.draft.extracted.customerDataMentioned).toContain("Cross-customer");
  });

  it("covers crm-context, crm-applier, and all 3 reviewer action services", async () => {
    mockPrisma.crmAccount.findMany.mockResolvedValue([
      {
        id: "a1",
        name: "Vanguard Corp",
        accountCode: "ACC-1",
        industry: "Tech",
        status: "ACTIVE",
      },
    ]);
    mockPrisma.crmContact.findMany.mockResolvedValue([
      {
        id: "c1",
        accountId: "a1",
        ownerEmployeeId: "e1",
        name: "Priya Nair",
        email: "priya@vanguard.test",
        phone: "+91-9811001101",
        status: "ACTIVE",
        account: { name: "Vanguard Corp" },
        ownerEmployee: { name: "Karan" },
      },
    ]);
    mockPrisma.crmDeal.findMany.mockResolvedValue([
      {
        id: "d1",
        accountId: "a1",
        primaryContactId: "c1",
        ownerEmployeeId: "e1",
        dealCode: "DEAL-2001",
        dealName: "Vanguard Deal",
        dealValue: 350000,
        stage: "Qualified",
        expectedCloseDate: "2026-12-28",
        hasSignedProposal: true,
        account: { name: "Vanguard Corp" },
        primaryContact: null,
        ownerEmployee: { name: "Karan" },
      },
    ]);
    mockPrisma.crmEmployee.findMany.mockResolvedValue([
      {
        id: "e1",
        employeeCode: "EMP-1",
        name: "Karan",
        email: "karan@co.test",
        roleTitle: "AE",
        status: "ACTIVE",
      },
    ]);

    const ctx = await retrieveCrmContext({
      organizationId: "org-1",
      rawInputText: "Update DEAL-2001 for Vanguard Corp",
    });
    expect(ctx.deal?.dealCode).toBe("DEAL-2001");

    mockPrisma.crmDeal.update.mockResolvedValue({
      id: "d1",
      dealCode: "DEAL-2001",
      stage: "Proposal Sent",
      dealValue: 400000,
      nextAction: "Follow up",
      account: { name: "Vanguard Corp" },
      ownerEmployee: { name: "Karan" },
      accountId: "a1",
    });
    mockPrisma.crmDeal.create.mockResolvedValue({ id: "d2", dealCode: "DEAL-NEW" });
    mockPrisma.crmContact.create.mockResolvedValue({ id: "c2", name: "New Contact" });

    const appliedStage = await applyCrmMutation({
      organizationId: "org-1",
      extracted: {
        updateType: "Update deal stage",
        secondaryAction: "",
        accountName: "Vanguard Corp",
        contactName: "Priya Nair",
        contactEmail: "priya@vanguard.test",
        contactPhone: "",
        dealCode: "DEAL-2001",
        dealName: "Vanguard Deal",
        dealStage: "Proposal Sent",
        dealValue: 400000,
        expectedCloseDate: "2026-12-30",
        dealOwner: "Karan",
        leadSource: "Inbound",
        nextAction: "Follow up",
        notes: "Signed proposal",
        productOrService: "Suite",
        decisionMakers: "Priya Nair",
        risksOrBlockers: "",
        lossReason: "",
        evidenceSummary: "Signed proposal",
        hasSupportingEvidence: true,
        isDeleteRequest: false,
        isPrivacyConsentChange: false,
      },
      context: ctx,
    });
    expect(appliedStage.appliedSummary).toContain("DEAL-2001");

    mockPrisma.invoice.findUnique.mockResolvedValue({
      id: "inv-1",
      organizationId: "org-1",
      status: "NEEDS_REVIEW",
    });
    mockPrisma.invoice.update.mockResolvedValue({
      id: "inv-1",
      status: "APPROVED",
    });
    const invApproved = await handleReviewerDecision(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ comment: "Verified PO and GST" }),
      }),
      "inv-1",
      "APPROVE"
    );
    expect(invApproved.status).toBe(200);

    mockPrisma.refundRequest.findUnique.mockResolvedValue({
      id: "ref-1",
      organizationId: "org-1",
      status: "NEEDS_REVIEW",
      requestedAmount: 1500,
      orderId: "ord-1",
      orderNumberRaw: "ORD-1",
      organization: { refundPolicy: { maxNoManagerAmount: 5000 } },
    });
    mockPrisma.refundRequest.update.mockResolvedValue({ id: "ref-1", status: "APPROVED" });
    const refApprove = await handleRefundReviewerDecision(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ comment: "Ok" }),
      }),
      "ref-1",
      "APPROVE"
    );
    expect(refApprove.status).toBe(200);

    mockPrisma.customerReply.findUnique.mockResolvedValue({
      id: "rep-1",
      organizationId: "org-1",
      status: "NEEDS_REVIEW",
      draftReply: "Your order ORD-2001 is Shipped.",
      suggestedSaferReply: "",
      customerId: "c1",
      customer: { name: "Priya", email: "priya@e2e.test" },
      customerMessage: {
        channel: "EMAIL",
        ticketReference: "T1",
        orderNumberRaw: "ORD-2001",
        messageText: "Status?",
        customerNameRaw: "Priya",
        customerEmailRaw: "priya@e2e.test",
      },
      order: null,
      orderId: null,
    });
    mockPrisma.customerReply.update.mockResolvedValue({ id: "rep-1", status: "ESCALATED" });
    const repEscalate = await executeReplyReviewerAction({
      customerReplyId: "rep-1",
      reviewerId: "u1",
      reviewerName: "Admin",
      reviewerRole: "ADMIN",
      decision: "ESCALATE",
      comment: "Needs supervisor",
    });
    expect(repEscalate.ok).toBe(true);
  });
});
