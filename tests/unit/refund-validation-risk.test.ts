import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Customer, Order, RefundPolicy } from "@prisma/client";
import type { ExtractedRefundData } from "@/lib/types";

vi.mock("@/lib/llm", () => ({
  callStructuredJsonLLM: vi.fn().mockResolvedValue(null),
}));

import {
  validateRefundClaims,
  type RefundValidationOutput,
} from "@/lib/services/refund-validator";
import { calculateRefundRiskAndRoute } from "@/lib/services/refund-risk-scorer";
import { buildRefundClaimDrafts } from "@/lib/services/refund-claim-generator";

const daysAgo = (days: number) =>
  new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);

const basePolicy: RefundPolicy = {
  id: "rpol-1",
  organizationId: "org-1",
  refundWindowDays: 14,
  maxAutoApproveAmount: 3000,
  maxNoManagerAmount: 5000,
  blockDuplicateRefunds: true,
  requireManagerOutsideWindow: true,
  blockOutsideWindow: true,
  requireReviewMissingProof: true,
  blockDigitalProducts: true,
  allowDigitalOverride: false,
  requireManagerAboveLimit: true,
  requireReviewHighRisk: true,
  requireMethodMatch: true,
  updatedAt: new Date(),
};

const baseCustomer: Customer = {
  id: "cust-1",
  organizationId: "org-1",
  name: "Priya Sharma",
  email: "priya@example.com",
  phone: "+91-9820112201",
  previousRefundCount: 0,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const baseOrder: Order & { customer: Customer } = {
  id: "ord-1",
  organizationId: "org-1",
  customerId: "cust-1",
  orderNumber: "ORD-1001",
  productName: "Wireless Earbuds",
  productCategory: "Audio Electronics",
  isDigital: false,
  isHighRiskCategory: false,
  orderAmount: 2400,
  currency: "INR",
  paymentMethod: "UPI",
  purchaseDate: daysAgo(8),
  deliveryDate: daysAgo(4),
  confirmedDeliveryDate: daysAgo(4),
  status: "DELIVERED",
  createdAt: new Date(),
  updatedAt: new Date(),
  customer: baseCustomer,
};

function makeRefundData(overrides: Partial<ExtractedRefundData> = {}): ExtractedRefundData {
  return {
    customerName: "Priya Sharma",
    customerEmail: "priya@example.com",
    orderId: "ORD-1001",
    productName: "Wireless Earbuds",
    productCategory: "Audio Electronics",
    purchaseDate: daysAgo(8),
    deliveryDate: daysAgo(4),
    refundReason: "Damaged product",
    requestedAmount: 1800,
    currency: "INR",
    refundMethod: "UPI",
    customerSentiment: "Polite",
    evidenceMentioned: "Attached unboxing photo",
    ...overrides,
  };
}

describe("Refund Validation & Risk Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auto-approves a valid refund within window with proof and low risk", async () => {
    const validation = await validateRefundClaims({
      currentRefundId: "ref-new",
      data: makeRefundData(),
      originalMessage: "My Wireless Earbuds ORD-1001 arrived damaged. Photo proof attached.",
      proofFileName: "damage-photo.jpg",
      orders: [baseOrder],
      customers: [baseCustomer],
      existingRefunds: [],
      policy: basePolicy,
    });

    expect(validation.flags.anyFailed).toBe(false);
    const routed = calculateRefundRiskAndRoute({
      requestedAmount: 1800,
      validation,
      policy: basePolicy,
    });

    expect(routed.level).toBe("LOW");
    expect(routed.routingDecision).toBe("AUTO_APPROVED");
  });

  it("blocks duplicate refund requests for the same order", async () => {
    const validation = await validateRefundClaims({
      currentRefundId: "ref-new",
      data: makeRefundData(),
      originalMessage: "Refund ORD-1001 again please",
      proofFileName: "damage-photo.jpg",
      orders: [baseOrder],
      customers: [baseCustomer],
      existingRefunds: [
        {
          id: "ref-prev",
          orderNumberRaw: "ORD-1001",
          customerId: "cust-1",
          requestedAmount: 1800,
          status: "APPROVED",
          refundReasonRaw: "Damaged product",
          createdAt: new Date(),
        },
      ],
      policy: basePolicy,
    });

    expect(validation.flags.duplicateDetected).toBe(true);
    const routed = calculateRefundRiskAndRoute({
      requestedAmount: 1800,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("blocks refund claims outside the configured return window", async () => {
    const oldOrder: Order & { customer: Customer } = {
      ...baseOrder,
      purchaseDate: daysAgo(45),
      deliveryDate: daysAgo(35),
      confirmedDeliveryDate: daysAgo(35),
    };

    const validation = await validateRefundClaims({
      currentRefundId: "ref-new",
      data: makeRefundData({ purchaseDate: daysAgo(45), deliveryDate: daysAgo(35) }),
      originalMessage: "Requesting refund for ORD-1001 delivered last month.",
      proofFileName: "damage-photo.jpg",
      orders: [oldOrder],
      customers: [baseCustomer],
      existingRefunds: [],
      policy: basePolicy,
    });

    expect(validation.flags.outsideWindow).toBe(true);
    const routed = calculateRefundRiskAndRoute({
      requestedAmount: 1800,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("routes refunds exceeding auto-approve limit and missing damage proof to review", async () => {
    const highValueOrder: Order & { customer: Customer } = {
      ...baseOrder,
      orderAmount: 12000,
    };

    const validation = await validateRefundClaims({
      currentRefundId: "ref-new",
      data: makeRefundData({ requestedAmount: 8500, evidenceMentioned: "" }),
      originalMessage: "My order ORD-1001 arrived broken, please refund ₹8,500.",
      proofFileName: "",
      orders: [highValueOrder],
      customers: [baseCustomer],
      existingRefunds: [],
      policy: basePolicy,
    });

    expect(validation.flags.aboveAutoApproveLimit).toBe(true);
    expect(validation.flags.aboveManagerLimit).toBe(true);
    expect(validation.flags.missingEvidence).toBe(true);

    const routed = calculateRefundRiskAndRoute({
      requestedAmount: 8500,
      validation,
      policy: basePolicy,
    });
    expect(routed.routingDecision).toBe("NEEDS_REVIEW");
  });

  it("handles malformed dates, negative amounts, and empty fields safely", async () => {
    const badData = makeRefundData({
      customerName: "",
      customerEmail: "",
      orderId: "",
      purchaseDate: "invalid-date",
      deliveryDate: "",
      requestedAmount: -100,
      refundReason: "",
    });

    const validation = await validateRefundClaims({
      currentRefundId: "ref-bad",
      data: badData,
      originalMessage: "",
      proofFileName: "",
      orders: [baseOrder],
      customers: [baseCustomer],
      existingRefunds: [],
      policy: basePolicy,
    });

    expect(validation.flags.orderMissing).toBe(true);
    expect(validation.flags.exceedsOrderAmount).toBe(true);
    const drafts = buildRefundClaimDrafts(badData);
    expect(drafts).toHaveLength(12);
    expect(drafts.find((d) => d.claimKey === "orderId")?.extractedValue).toBe("Missing");
  });

  it("produces LOW, MEDIUM, HIGH, and CRITICAL risk levels accurately", () => {
    const makeVal = (
      flagOverrides: Partial<RefundValidationOutput["flags"]> = {},
      aiOverrides: Partial<RefundValidationOutput["aiVerification"]> = {}
    ): RefundValidationOutput => ({
      results: [],
      evidence: [],
      matchedOrder: baseOrder,
      matchedCustomer: baseCustomer,
      previousOrderRefunds: [],
      aiVerification: {
        clearlyRequestsRefund: true,
        reasonMatchesIssue: true,
        amountReasonable: true,
        contradictionsDetected: false,
        customerEligibleByHistory: true,
        suspiciousOrFraudulent: false,
        confidence: 0.95,
        recommendedAction: "AUTO_APPROVE",
        explanation: "Clean",
        ...aiOverrides,
      },
      flags: {
        orderMissing: false,
        customerMismatch: false,
        outsideWindow: false,
        exceedsOrderAmount: false,
        aboveAutoApproveLimit: false,
        aboveManagerLimit: false,
        duplicateDetected: false,
        unclearReason: false,
        missingEvidence: false,
        digitalBlocked: false,
        highRiskCategory: false,
        multiplePreviousRefunds: false,
        anyFailed: false,
        ...flagOverrides,
      },
    });

    expect(
      calculateRefundRiskAndRoute({
        requestedAmount: 1000,
        validation: makeVal(),
        policy: basePolicy,
      }).level
    ).toBe("LOW");

    const med = calculateRefundRiskAndRoute({
      requestedAmount: 4500,
      validation: makeVal({ aboveAutoApproveLimit: true, missingEvidence: true }),
      policy: basePolicy,
    });
    expect(med.level).toBe("MEDIUM");
    expect(med.score).toBe(35);

    const high = calculateRefundRiskAndRoute({
      requestedAmount: 4500,
      validation: makeVal({
        outsideWindow: true,
        exceedsOrderAmount: true,
        missingEvidence: true,
      }),
      policy: basePolicy,
    });
    expect(high.level).toBe("HIGH");
    expect(high.score).toBe(70);

    const crit = calculateRefundRiskAndRoute({
      requestedAmount: 10000,
      validation: makeVal({
        duplicateDetected: true,
        outsideWindow: true,
        exceedsOrderAmount: true,
        digitalBlocked: true,
      }),
      policy: basePolicy,
    });
    expect(crit.level).toBe("CRITICAL");
    expect(crit.score).toBe(100);
    expect(crit.routingDecision).toBe("BLOCKED");
  });
});
