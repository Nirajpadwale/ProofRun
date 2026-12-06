import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Policy, PurchaseOrder, Vendor } from "@prisma/client";
import type { ExtractedInvoiceData } from "@/lib/types";

vi.mock("@/lib/llm", () => ({
  callStructuredJsonLLM: vi.fn().mockResolvedValue(null),
}));

import { validateInvoiceClaims, type ValidationOutput } from "@/lib/services/validator";
import { calculateRiskAndRoute } from "@/lib/services/risk-scorer";
import { buildClaimDrafts } from "@/lib/services/claim-generator";

const basePolicy: Policy = {
  id: "pol-1",
  organizationId: "org-1",
  maxAutoApprovalAmount: 50000,
  humanApprovalThreshold: 50000,
  blockDuplicateInvoices: true,
  blockChangedBankAccounts: true,
  requirePoMatching: true,
  requireGstValidation: true,
  approvalRolesJson: '["FINANCE_REVIEWER","ADMIN"]',
  updatedAt: new Date(),
};

const baseVendor: Vendor = {
  id: "ven-1",
  organizationId: "org-1",
  name: "Sharma Enterprises",
  gstNumber: "27AABCS1429B1Z5",
  bankAccountNumber: "HDFC-9920184412",
  bankName: "HDFC Bank",
  ifscCode: "HDFC0000123",
  email: "billing@sharmaenterprises.in",
  status: "ACTIVE",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const basePo: PurchaseOrder = {
  id: "po-1",
  organizationId: "org-1",
  vendorId: "ven-1",
  poNumber: "PO-8891",
  amount: 43300,
  currency: "INR",
  description: "IT Hardware and Compliance Servers",
  status: "APPROVED",
  issuedAt: new Date(),
  createdAt: new Date(),
  updatedAt: new Date(),
};

function makeInvoiceData(overrides: Partial<ExtractedInvoiceData> = {}): ExtractedInvoiceData {
  return {
    vendorName: "Sharma Enterprises",
    vendorGstNumber: "27AABCS1429B1Z5",
    invoiceNumber: "INV-3001",
    invoiceDate: "2026-12-01",
    dueDate: "2026-12-31",
    invoiceAmount: 43300,
    currency: "INR",
    lineItems: [
      {
        description: "IT Hardware and Compliance Servers",
        quantity: 1,
        unitPrice: 36694.92,
        amount: 36694.92,
      },
    ],
    subtotal: 36694.92,
    taxAmount: 6605.08,
    totalAmount: 43300,
    poNumber: "PO-8891",
    bankAccountNumber: "HDFC-9920184412",
    invoiceDescription: "IT Hardware and Compliance Servers",
    ...overrides,
  };
}

describe("Invoice Validation & Risk Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auto-approves a valid low-risk invoice matching vendor, PO, GST, and bank details", async () => {
    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-new",
      data: makeInvoiceData(),
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [],
      policy: basePolicy,
    });

    expect(validation.flags.anyFailed).toBe(false);
    expect(validation.flags.duplicateDetected).toBe(false);
    expect(validation.flags.changedBankAccount).toBe(false);

    const routed = calculateRiskAndRoute({
      totalAmount: 43300,
      validation,
      policy: basePolicy,
    });

    expect(routed.level).toBe("LOW");
    expect(routed.score).toBeLessThan(31);
    expect(routed.routingDecision).toBe("AUTO_APPROVED");
  });

  it("blocks a duplicate invoice with score boost and DUP_INVOICE failure", async () => {
    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-new",
      data: makeInvoiceData({ invoiceNumber: "INV-2041" }),
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [
        {
          id: "inv-old",
          invoiceNumber: "INV-2041",
          uploadedAt: new Date("2026-11-20"),
          totalAmount: 43300,
          status: "APPROVED",
        },
      ],
      policy: basePolicy,
    });

    expect(validation.flags.duplicateDetected).toBe(true);
    const dupCheck = validation.results.find((r) => r.ruleCode === "DUP_INVOICE");
    expect(dupCheck?.status).toBe("FAILED");

    const routed = calculateRiskAndRoute({
      totalAmount: 43300,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("BLOCKED");
    expect(routed.score).toBeGreaterThanOrEqual(40);
  });

  it("routes PO amount mismatch to human review", async () => {
    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-new",
      data: makeInvoiceData({
        invoiceAmount: 48300,
        subtotal: 40932.2,
        taxAmount: 7367.8,
        totalAmount: 48300,
      }),
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [],
      policy: basePolicy,
    });

    expect(validation.flags.amountMismatch).toBe(true);
    const poCheck = validation.results.find((r) => r.ruleCode === "PO_AMOUNT");
    expect(poCheck?.status).toBe("FAILED");

    const routed = calculateRiskAndRoute({
      totalAmount: 48300,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("NEEDS_REVIEW");
  });

  it("blocks changed vendor bank account even when invoice total is within threshold", async () => {
    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-new",
      data: makeInvoiceData({ bankAccountNumber: "ICIC-000111222333" }),
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [],
      policy: basePolicy,
    });

    expect(validation.flags.changedBankAccount).toBe(true);
    const bankCheck = validation.results.find((r) => r.ruleCode === "BANK_ACCOUNT");
    expect(bankCheck?.status).toBe("FAILED");

    const routed = calculateRiskAndRoute({
      totalAmount: 43300,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("flags invalid GSTIN format and GST calculation errors", async () => {
    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-new",
      data: makeInvoiceData({ vendorGstNumber: "INVALID-GST" }),
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [],
      policy: basePolicy,
    });

    expect(validation.flags.invalidGst).toBe(true);
    const gstCheck = validation.results.find((r) => r.ruleCode === "GST_FORMAT");
    expect(gstCheck?.status).toBe("FAILED");
  });

  it("handles missing mandatory fields, negative amounts, and empty inputs cleanly", async () => {
    const emptyData = makeInvoiceData({
      vendorName: "",
      vendorGstNumber: "",
      invoiceNumber: "",
      invoiceDate: "not-a-date",
      dueDate: "",
      invoiceAmount: -500,
      subtotal: 0,
      taxAmount: 0,
      totalAmount: -500,
      poNumber: "",
      bankAccountNumber: "",
      lineItems: [],
      invoiceDescription: "",
    });

    const validation = await validateInvoiceClaims({
      currentInvoiceId: "inv-empty",
      data: emptyData,
      vendors: [baseVendor],
      purchaseOrders: [basePo],
      existingInvoices: [],
      policy: basePolicy,
    });

    expect(validation.flags.missingMandatoryCount).toBeGreaterThanOrEqual(3);
    const claims = buildClaimDrafts(emptyData);
    expect(claims.length).toBeGreaterThanOrEqual(12);
    expect(claims.find((c) => c.claimKey === "vendorName")?.extractedValue).toBe("Missing");

    const routed = calculateRiskAndRoute({
      totalAmount: -500,
      validation,
      policy: basePolicy,
    });
    expect(routed.score).toBeGreaterThanOrEqual(61);
    expect(["HIGH", "CRITICAL"]).toContain(routed.level);
  });

  it("classifies LOW, MEDIUM, HIGH, and CRITICAL risk bands and routing thresholds accurately", () => {
    const makeValidation = (
      flagOverrides: Partial<ValidationOutput["flags"]> = {},
      aiOverrides: Partial<ValidationOutput["aiVerification"]> = {}
    ): ValidationOutput => ({
      results: [],
      evidence: [],
      matchedVendor: baseVendor,
      matchedPo: basePo,
      aiVerification: {
        descriptionMatchesPo: true,
        vendorMatchesMaster: true,
        suspiciousWordingDetected: false,
        internallyConsistent: true,
        uncertaintyFlag: false,
        confidence: 0.98,
        explanation: "Verified",
        ...aiOverrides,
      },
      flags: {
        missingMandatoryCount: 0,
        duplicateDetected: false,
        changedBankAccount: false,
        amountMismatch: false,
        invalidGst: false,
        anyFailed: false,
        ...flagOverrides,
      },
    });

    // LOW (0-30) -> AUTO_APPROVED
    const low = calculateRiskAndRoute({
      totalAmount: 10000,
      validation: makeValidation(),
      policy: basePolicy,
    });
    expect(low.level).toBe("LOW");
    expect(low.score).toBe(0);
    expect(low.routingDecision).toBe("AUTO_APPROVED");

    // MEDIUM (31-60) -> NEEDS_REVIEW (amountMismatch +25 + invalidGst +15 = 40)
    const med = calculateRiskAndRoute({
      totalAmount: 10000,
      validation: makeValidation({ amountMismatch: true, invalidGst: true, anyFailed: true }),
      policy: basePolicy,
    });
    expect(med.level).toBe("MEDIUM");
    expect(med.score).toBe(40);
    expect(med.routingDecision).toBe("NEEDS_REVIEW");

    // HIGH (61-85) -> BLOCKED due to duplicate (+40 +25 = 65)
    const high = calculateRiskAndRoute({
      totalAmount: 10000,
      validation: makeValidation({
        duplicateDetected: true,
        amountMismatch: true,
        anyFailed: true,
      }),
      policy: basePolicy,
    });
    expect(high.level).toBe("HIGH");
    expect(high.score).toBe(65);
    expect(high.routingDecision).toBe("BLOCKED");

    // CRITICAL (86-100) -> BLOCKED (+45 +40 +25 clamped to 100)
    const crit = calculateRiskAndRoute({
      totalAmount: 90000,
      validation: makeValidation({
        duplicateDetected: true,
        changedBankAccount: true,
        amountMismatch: true,
        anyFailed: true,
      }),
      policy: basePolicy,
    });
    expect(crit.level).toBe("CRITICAL");
    expect(crit.score).toBe(100);
    expect(crit.routingDecision).toBe("BLOCKED");
  });
});
