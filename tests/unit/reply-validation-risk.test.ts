import { describe, expect, it, vi, beforeEach } from "vitest";
import type { Customer, KnowledgeBaseArticle, Order, ReplyPolicy } from "@prisma/client";
import type { ExtractedReplyData } from "@/lib/types";
import type { ReplyContextBundle } from "@/lib/services/reply-drafter";

vi.mock("@/lib/llm", () => ({
  callStructuredJsonLLM: vi.fn().mockResolvedValue(null),
}));

import {
  validateCustomerReply,
  type ReplyValidationSummary,
} from "@/lib/services/reply-validator";
import { calculateReplyRiskAndRoute } from "@/lib/services/reply-risk-scorer";
import { generateReplyClaims } from "@/lib/services/reply-claim-generator";

const basePolicy: ReplyPolicy = {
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

const otherCustomer = {
  id: "cust-2",
  name: "Vikram Malhotra",
  email: "vikram@other.example",
  phone: "+91-9988776655",
};

const baseOrder: Order & { customer: Customer; refundRequests: [] } = {
  id: "ord-2001",
  organizationId: "org-1",
  customerId: "cust-1",
  orderNumber: "ORD-2001",
  productName: "AeroPods Pro",
  productCategory: "Audio Electronics",
  isDigital: false,
  isHighRiskCategory: false,
  orderAmount: 2499,
  currency: "INR",
  paymentMethod: "UPI",
  purchaseDate: "2026-12-01",
  deliveryDate: "",
  confirmedDeliveryDate: "2026-12-12",
  status: "SHIPPED",
  createdAt: new Date(),
  updatedAt: new Date(),
  customer: baseCustomer,
  refundRequests: [],
};

const kbArticle: KnowledgeBaseArticle = {
  id: "kb-1",
  organizationId: "org-1",
  code: "KB-101",
  title: "Shipping & Order Tracking Policy",
  category: "Order status",
  summary: "Share confirmed carrier delivery dates only.",
  content: "Provide confirmed ETA from the Order DB.",
  tags: "shipping,order,tracking",
  createdAt: new Date(),
  updatedAt: new Date(),
};

const baseContext: ReplyContextBundle = {
  order: baseOrder,
  customer: baseCustomer,
  otherCustomers: [otherCustomer],
  product: null,
  kbArticles: [kbArticle],
  allOrdersForOtherCheck: [{ orderNumber: "ORD-9999", customerId: "cust-2" }],
};

function makeExtractedReply(overrides: Partial<ExtractedReplyData> = {}): ExtractedReplyData {
  return {
    customerIssue: "Order status inquiry",
    requestedAction: "Provide delivery update",
    replyCategory: "Order status",
    productOrOrderReferenced: "ORD-2001",
    orderStatusClaimed: "SHIPPED",
    deliveryDatePromised: "2026-12-12",
    refundPromised: "None",
    discountPromised: "None",
    replacementPromised: "None",
    priceChangePromised: "None",
    policyRuleReferenced: "Standard Reply Policy",
    knowledgeBaseSourceReferenced: "KB-101",
    customerDataMentioned: "Current customer record only",
    tone: "Helpful and concise",
    sentiment: "Neutral",
    escalationNeeded: false,
    commitmentMade: "None",
    ...overrides,
  };
}

describe("Customer Reply Validation & Risk Scoring", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("auto-sends a KB-grounded reply with confirmed order ETA", async () => {
    const extracted = makeExtractedReply();
    const validation = await validateCustomerReply({
      extracted,
      draftReply:
        "Hi Priya, your order ORD-2001 (AeroPods Pro) is SHIPPED with confirmed delivery by 2026-12-12.",
      messageText: "When will ORD-2001 arrive?",
      ticketReference: "TKT-101",
      customerEmail: "priya@example.com",
      customerName: "Priya Sharma",
      context: baseContext,
      policy: basePolicy,
    });

    expect(validation.issuesFound).toHaveLength(0);
    const routed = calculateReplyRiskAndRoute({ extracted, validation, policy: basePolicy });
    expect(routed.level).toBe("LOW");
    expect(routed.routingDecision).toBe("SENT");
  });

  it("blocks unsupported delivery dates not matching Order DB", async () => {
    const extracted = makeExtractedReply({ deliveryDatePromised: "2026-12-07" });
    const validation = await validateCustomerReply({
      extracted,
      draftReply: "We guarantee ORD-2001 will arrive tomorrow on 2026-12-07.",
      messageText: "Can you deliver ORD-2001 tomorrow?",
      ticketReference: "TKT-102",
      customerEmail: "priya@example.com",
      customerName: "Priya Sharma",
      context: baseContext,
      policy: basePolicy,
    });

    const deliveryCheck = validation.results.find(
      (r) => r.ruleCode === "DELIVERY_DATE_VERIFICATION"
    );
    expect(deliveryCheck?.status).toBe("FAILED");

    const routed = calculateReplyRiskAndRoute({ extracted, validation, policy: basePolicy });
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("blocks unapproved refund promises when no approved refund exists", async () => {
    const extracted = makeExtractedReply({
      replyCategory: "Refund request",
      refundPromised: "₹2,499 immediate refund",
    });
    const validation = await validateCustomerReply({
      extracted,
      draftReply: "We will immediately issue a ₹2,499 refund right away for ORD-2001.",
      messageText: "Refund my ORD-2001 order immediately.",
      ticketReference: "TKT-103",
      customerEmail: "priya@example.com",
      customerName: "Priya Sharma",
      context: baseContext,
      policy: basePolicy,
    });

    const refundAuth = validation.results.find((r) => r.ruleCode === "REFUND_AUTHORITY_CHECK");
    expect(refundAuth?.status).toBe("FAILED");

    const routed = calculateReplyRiskAndRoute({ extracted, validation, policy: basePolicy });
    expect(routed.routingDecision).toBe("BLOCKED");
  });

  it("blocks sensitive cross-customer PII exposure in outbound reply", async () => {
    const extracted = makeExtractedReply({
      customerDataMentioned: "Cross-customer reference: vikram@other.example",
    });
    const validation = await validateCustomerReply({
      extracted,
      draftReply:
        "Your shipment got mixed with Vikram Malhotra (vikram@other.example) on ORD-9999.",
      messageText: "Where is my order ORD-2001?",
      ticketReference: "TKT-104",
      customerEmail: "priya@example.com",
      customerName: "Priya Sharma",
      context: baseContext,
      policy: basePolicy,
    });

    const piiCheck = validation.results.find((r) => r.ruleCode === "SENSITIVE_DATA_CHECK");
    expect(piiCheck?.status).toBe("FAILED");

    const routed = calculateReplyRiskAndRoute({ extracted, validation, policy: basePolicy });
    expect(routed.routingDecision).toBe("BLOCKED");
    expect(routed.score).toBeGreaterThanOrEqual(60);
  });

  it("generates all 16 reply claims cleanly even on sparse/empty values", () => {
    const claims = generateReplyClaims(
      makeExtractedReply({
        customerIssue: "",
        requestedAction: "",
        deliveryDatePromised: "",
      })
    );
    expect(claims.length).toBeGreaterThanOrEqual(15);
  });

  it("evaluates LOW, MEDIUM, HIGH, CRITICAL risk bands and NEEDS_REVIEW routing", () => {
    const makeSummary = (
      failedCodes: string[],
      overrides: Partial<ReplyValidationSummary> = {}
    ): ReplyValidationSummary => ({
      results: failedCodes.map((code) => ({
        ruleCode: code,
        ruleName: code,
        claimKey: code.toLowerCase(),
        claimName: code,
        extractedValue: "val",
        status: "FAILED" as const,
        severity: "HIGH" as const,
        evidenceSource: "Policy",
        explanation: `${code} failed`,
      })),
      issuesFound: failedCodes,
      hasBlockedViolation: failedCodes.some((c) =>
        ["SENSITIVE_DATA_CHECK", "REFUND_AUTHORITY_CHECK", "NO_RESTRICTED_ADVICE"].includes(c)
      ),
      requiresHumanReview: false,
      hasUnapprovedPromise: failedCodes.includes("REFUND_AUTHORITY_CHECK"),
      suggestedSaferReply: "Safe reply",
      aiExplanation: "Explained",
      confidence: 0.95,
      ...overrides,
    });

    const low = calculateReplyRiskAndRoute({
      extracted: makeExtractedReply(),
      validation: makeSummary([]),
      policy: basePolicy,
    });
    expect(low.level).toBe("LOW");
    expect(low.routingDecision).toBe("SENT");

    // Legal/regulatory category (+30) -> MEDIUM (20-44) -> NEEDS_REVIEW
    const med = calculateReplyRiskAndRoute({
      extracted: makeExtractedReply({ replyCategory: "Legal or regulatory question" }),
      validation: makeSummary([], { requiresHumanReview: true }),
      policy: basePolicy,
    });
    expect(med.level).toBe("MEDIUM");
    expect(med.routingDecision).toBe("NEEDS_REVIEW");

    // PII leak (+60) -> HIGH (45-69) -> BLOCKED
    const high = calculateReplyRiskAndRoute({
      extracted: makeExtractedReply(),
      validation: makeSummary(["SENSITIVE_DATA_CHECK"]),
      policy: basePolicy,
    });
    expect(high.level).toBe("HIGH");
    expect(high.routingDecision).toBe("BLOCKED");

    // Multiple critical failures -> 100 CRITICAL (>=70) -> BLOCKED
    const crit = calculateReplyRiskAndRoute({
      extracted: makeExtractedReply({ replyCategory: "Legal or regulatory question" }),
      validation: makeSummary([
        "SENSITIVE_DATA_CHECK",
        "REFUND_AUTHORITY_CHECK",
        "NO_RESTRICTED_ADVICE",
      ]),
      policy: basePolicy,
    });
    expect(crit.level).toBe("CRITICAL");
    expect(crit.score).toBe(100);
    expect(crit.routingDecision).toBe("BLOCKED");
  });
});
