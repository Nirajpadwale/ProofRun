import { describe, expect, it, vi, beforeEach } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    apiKey: {
      findUnique: vi.fn(),
      update: vi.fn().mockResolvedValue({}),
    },
    usageChargeLog: {
      create: vi.fn().mockResolvedValue({ id: "chg-1" }),
    },
    organization: {
      update: vi.fn().mockResolvedValue({}),
    },
    auditEvent: {
      create: vi.fn().mockResolvedValue({ id: "aud-1" }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    refundAuditEvent: {
      create: vi.fn().mockResolvedValue({ id: "raud-1" }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    replyAuditEvent: {
      create: vi.fn().mockResolvedValue({ id: "repaud-1" }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    crmUpdateAuditEvent: {
      create: vi.fn().mockResolvedValue({ id: "caud-1" }),
      findMany: vi.fn().mockResolvedValue([]),
    },
  },
}));

vi.mock("@/lib/db", () => ({
  prisma: mockPrisma,
}));

import {
  authenticateApiKey,
  generateRawApiKey,
  hashApiKey,
  recordUsageCharge,
} from "@/lib/services/saas-gateway";
import { mockExtractInvoice } from "@/lib/services/mock-extractor";
import { inferProductCategory, mockExtractRefund } from "@/lib/services/refund-mock-extractor";
import { generateCrmClaims, toLocalIsoDate } from "@/lib/services/crm-extractor";
import { detectSentiment, normalizeReplyCategory } from "@/lib/services/reply-drafter";
import { logAuditEvent, getInvoiceAuditTrail } from "@/lib/services/audit";
import { logRefundAuditEvent, getRefundAuditTrail } from "@/lib/services/refund-audit";
import { logReplyAuditEvent, getReplyAuditTrail } from "@/lib/services/reply-audit";
import { logCrmAuditEvent, getCrmAuditTrail } from "@/lib/services/crm-audit";

describe("SaaS Gateway, Extractors & Audit Helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("generates and hashes API keys deterministically", () => {
    const pair = generateRawApiKey();
    expect(pair.rawKey).toMatch(/^pr_live_[a-f0-9]{36}$/);
    expect(pair.keyPrefix).toBe(pair.rawKey.slice(0, 14));
    expect(hashApiKey(pair.rawKey)).toBe(pair.keyHash);
    expect(hashApiKey(`  ${pair.rawKey}  `)).toBe(pair.keyHash);
  });

  it("rejects missing, invalid, and out-of-scope API keys and authenticates valid keys", async () => {
    const missing = await authenticateApiKey(null, "INVOICE_PAYMENT");
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.status).toBe(401);

    mockPrisma.apiKey.findUnique.mockResolvedValueOnce(null);
    const invalid = await authenticateApiKey("Bearer pr_live_bad", "INVOICE_PAYMENT");
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.status).toBe(401);

    mockPrisma.apiKey.findUnique.mockResolvedValueOnce({
      id: "key-1",
      status: "ACTIVE",
      allowedModulesJson: '["CUSTOMER_REFUND"]',
      organization: {
        id: "org-1",
        name: "Vanguard Retail",
        moduleSubscriptions: [
          { moduleKey: "INVOICE_PAYMENT", enabled: true, pricePerCallInr: 5 },
        ],
      },
    });
    const wrongScope = await authenticateApiKey("pr_live_valid", "INVOICE_PAYMENT");
    expect(wrongScope.ok).toBe(false);
    if (!wrongScope.ok) expect(wrongScope.status).toBe(403);

    mockPrisma.apiKey.findUnique.mockResolvedValueOnce({
      id: "key-1",
      status: "ACTIVE",
      allowedModulesJson: '["INVOICE_PAYMENT"]',
      organization: {
        id: "org-1",
        name: "Vanguard Retail",
        moduleSubscriptions: [
          { moduleKey: "INVOICE_PAYMENT", enabled: true, pricePerCallInr: 7 },
        ],
      },
    });
    const valid = await authenticateApiKey("pr_live_valid", "INVOICE_PAYMENT");
    expect(valid.ok).toBe(true);
    if (valid.ok) expect(valid.pricePerCallInr).toBe(7);
  });

  it("records usage charge, decrements wallet balance, and increments API call counter", async () => {
    await recordUsageCharge({
      organizationId: "org-1",
      apiKeyId: "key-1",
      moduleKey: "INVOICE_PAYMENT",
      referenceId: "inv-1",
      actionLabel: "Invoice verification",
      amountInr: 5,
    });
    expect(mockPrisma.usageChargeLog.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.organization.update).toHaveBeenCalledTimes(1);
    expect(mockPrisma.apiKey.update).toHaveBeenCalledTimes(1);
  });

  it("extracts invoice text fields and handles empty text gracefully", () => {
    const empty = mockExtractInvoice("", "blank.pdf");
    expect(empty.totalAmount).toBe(0);
    expect(empty.currency).toBe("INR");

    const parsed = mockExtractInvoice(
      [
        "Vendor Name: Sharma Enterprises",
        "GSTIN: 27AABCS1429B1Z5",
        "Invoice Number: INV-9001",
        "Invoice Date: 2026-12-01",
        "Due Date: 2026-12-30",
        "PO Number: PO-8891",
        "Bank Account: HDFC-9920184412",
        "Line Item 1: Cloud Servers (Qty 2 x Rs. 10,000) = Rs. 20,000",
        "Subtotal: Rs. 20,000",
        "Tax: Rs. 3,600",
        "Total: Rs. 23,600",
      ].join("\n"),
      "inv-9001.pdf"
    );
    expect(parsed.vendorName).toBe("Sharma Enterprises");
    expect(parsed.invoiceNumber).toBe("INV-9001");
    expect(parsed.poNumber).toBe("PO-8891");
    expect(parsed.totalAmount).toBe(23600);
    expect(parsed.lineItems).toHaveLength(1);
  });

  it("extracts refund message details, categories, reply sentiment, and CRM claims", () => {
    expect(inferProductCategory("My wireless earbuds stopped working")).toBe(
      "Audio Electronics"
    );
    expect(inferProductCategory("")).toBe("General Merchandise");

    const refund = mockExtractRefund({
      customerMessage: "Order ORD-1002 smartwatch arrived broken, please refund ₹12,000.",
      orderIdOverride: "ORD-1002",
    });
    expect(refund.orderId).toBe("ORD-1002");
    expect(refund.requestedAmount).toBe(12000);

    expect(detectSentiment("Please fix this URGENTLY right now!")).toBe("Urgent");
    expect(normalizeReplyCategory("", "Where is my order tracking?")).toBe("Order status");
    expect(toLocalIsoDate("2026-12-20")).toBe("2026-12-20");

    const crmClaims = generateCrmClaims(
      {
        updateType: "Update deal stage",
        secondaryAction: "",
        accountName: "Vanguard Corp",
        contactName: "Priya Nair",
        contactEmail: "priya@vanguard.example",
        contactPhone: "",
        dealCode: "DEAL-2001",
        dealName: "Annual License",
        dealValue: 500000,
        dealStage: "Negotiation",
        expectedCloseDate: "2026-12-30",
        dealOwner: "Karan Verma",
        leadSource: "Inbound",
        nextAction: "Send quote",
        notes: "Confirmed timeline",
        productOrService: "Enterprise",
        decisionMakers: "Priya Nair",
        risksOrBlockers: "",
        lossReason: "",
        evidenceSummary: "Call summary",
        hasSupportingEvidence: true,
        isDeleteRequest: false,
        isPrivacyConsentChange: false,
      },
      {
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
      }
    );
    expect(crmClaims.length).toBeGreaterThanOrEqual(12);
  });

  it("persists and queries audit trail events across all 4 modules", async () => {
    await logAuditEvent({
      invoiceId: "inv-1",
      actorType: "REVIEWER",
      actorName: "Rohan",
      action: "Approved",
      result: "APPROVED",
    });
    await getInvoiceAuditTrail("inv-1");

    await logRefundAuditEvent({
      refundRequestId: "ref-1",
      actorType: "SYSTEM",
      actorName: "ProofRun",
      action: "Auto-approved",
      result: "AUTO_APPROVED",
    });
    await getRefundAuditTrail("ref-1");

    await logReplyAuditEvent({
      customerReplyId: "rep-1",
      actorType: "AI",
      actorName: "ProofRun",
      action: "Blocked",
      result: "BLOCKED",
    });
    await getReplyAuditTrail("rep-1");

    await logCrmAuditEvent({
      crmUpdateRequestId: "crm-1",
      actorType: "REVIEWER",
      actorName: "Admin",
      action: "Applied",
      result: "APPLIED",
    });
    await getCrmAuditTrail("crm-1");

    expect(mockPrisma.auditEvent.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.refundAuditEvent.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.replyAuditEvent.create).toHaveBeenCalledTimes(1);
    expect(mockPrisma.crmUpdateAuditEvent.create).toHaveBeenCalledTimes(1);
  });
});
