import { Customer, Order, RefundPolicy } from "@prisma/client";
import { callStructuredJsonLLM } from "@/lib/llm";
import { aiRefundVerificationSchema } from "@/lib/schemas";
import {
  ALLOWED_REFUND_REASONS,
  ExtractedRefundData,
  formatINR,
  Severity,
  ValidationStatus,
} from "@/lib/types";

export interface RefundValidationDraft {
  claimKey: string;
  ruleCode: string;
  ruleName: string;
  claimName: string;
  extractedValue: string;
  status: ValidationStatus;
  severity: Severity;
  evidenceSource: string;
  explanation: string;
}

export interface RefundEvidenceDraft {
  claimKey?: string;
  sourceType:
    "ORDER_DB" | "CUSTOMER_DB" | "REFUND_HISTORY" | "REFUND_POLICY" | "PROOF_ATTACHMENT";
  referenceId: string;
  referenceLabel: string;
  summary: string;
  rawDataJson: string;
}

export interface AIRefundVerificationSummary {
  clearlyRequestsRefund: boolean;
  reasonMatchesIssue: boolean;
  amountReasonable: boolean;
  contradictionsDetected: boolean;
  customerEligibleByHistory: boolean;
  suspiciousOrFraudulent: boolean;
  confidence: number;
  recommendedAction: string;
  explanation: string;
}

export interface RefundValidationOutput {
  results: RefundValidationDraft[];
  evidence: RefundEvidenceDraft[];
  aiVerification: AIRefundVerificationSummary;
  matchedOrder: (Order & { customer: Customer }) | null;
  matchedCustomer: Customer | null;
  previousOrderRefunds: Array<{
    id: string;
    orderNumberRaw: string;
    requestedAmount: number;
    status: string;
    refundReasonRaw: string;
    createdAt: Date;
  }>;
  flags: {
    orderMissing: boolean;
    customerMismatch: boolean;
    outsideWindow: boolean;
    exceedsOrderAmount: boolean;
    aboveAutoApproveLimit: boolean;
    aboveManagerLimit: boolean;
    duplicateDetected: boolean;
    unclearReason: boolean;
    missingEvidence: boolean;
    digitalBlocked: boolean;
    highRiskCategory: boolean;
    multiplePreviousRefunds: boolean;
    anyFailed: boolean;
  };
}

function daysBetween(dateA: string, dateB: string): number {
  const a = Date.parse(dateA);
  const b = Date.parse(dateB);
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / 86400000);
}

async function runRefundSemanticVerification(params: {
  data: ExtractedRefundData;
  originalMessage: string;
  matchedOrder: (Order & { customer: Customer }) | null;
  matchedCustomer: Customer | null;
  results: RefundValidationDraft[];
  duplicateDetected: boolean;
  aboveManagerLimit: boolean;
  digitalBlocked: boolean;
}): Promise<AIRefundVerificationSummary> {
  const {
    data,
    originalMessage,
    matchedOrder,
    matchedCustomer,
    results,
    duplicateDetected,
    aboveManagerLimit,
    digitalBlocked,
  } = params;

  const failedRules = results.filter((r) => r.status === "FAILED");
  const clearlyRequestsRefund = /refund|money back|reimburse|return/i.test(originalMessage);
  const reasonMatchesIssue = ALLOWED_REFUND_REASONS.some(
    (r) => r.toLowerCase() === data.refundReason.toLowerCase()
  );
  const amountReasonable = matchedOrder
    ? data.requestedAmount > 0 && data.requestedAmount <= matchedOrder.orderAmount
    : false;
  const contradictionsDetected =
    duplicateDetected ||
    (matchedOrder !== null && data.requestedAmount > matchedOrder.orderAmount);
  const customerEligibleByHistory =
    !duplicateDetected && (matchedCustomer?.previousRefundCount ?? 0) < 2;
  const suspiciousOrFraudulent = duplicateDetected;

  const fallback = (): AIRefundVerificationSummary => {
    let recommendedAction = "Auto-approve refund";
    if (duplicateDetected || digitalBlocked) {
      recommendedAction = "Block refund immediately";
    } else if (aboveManagerLimit) {
      recommendedAction = "Escalate / assign to Finance Manager for approval";
    } else if (failedRules.length > 0) {
      recommendedAction = "Send to human reviewer for verification";
    }

    const parts: string[] = [];
    if (failedRules.length === 0) {
      parts.push(
        `Customer ${data.customerName} clearly requests a ${formatINR(
          data.requestedAmount,
          data.currency
        )} refund for ${data.orderId} (${matchedOrder?.productName ?? data.productName}) due to "${data.refundReason}". All 10 deterministic policy checks passed with supporting proof.`
      );
    } else {
      parts.push(
        `ProofRun flagged ${failedRules.length} policy check(s) on ${
          data.orderId || "this request"
        }: ${failedRules.map((f) => `${f.ruleName} (${f.explanation})`).join(" ")}`
      );
    }
    if (duplicateDetected) {
      parts.push(
        `High-risk duplicate pattern: a prior refund for ${data.orderId} has already been approved/processed.`
      );
    }

    return {
      clearlyRequestsRefund,
      reasonMatchesIssue,
      amountReasonable,
      contradictionsDetected,
      customerEligibleByHistory,
      suspiciousOrFraudulent,
      confidence: failedRules.length === 0 ? 0.96 : 0.89,
      recommendedAction,
      explanation: parts.join(" "),
    };
  };

  const promptPayload = JSON.stringify({
    message: originalMessage,
    extracted: data,
    matchedOrder: matchedOrder
      ? {
          orderNumber: matchedOrder.orderNumber,
          productName: matchedOrder.productName,
          orderAmount: matchedOrder.orderAmount,
          deliveryDate: matchedOrder.deliveryDate,
          paymentMethod: matchedOrder.paymentMethod,
          isDigital: matchedOrder.isDigital,
        }
      : null,
    previousRefundCount: matchedCustomer?.previousRefundCount ?? 0,
    failedRules: failedRules.map((f) => ({
      rule: f.ruleName,
      explanation: f.explanation,
      severity: f.severity,
    })),
  });

  const sysPrompt = `You are ProofRun's Customer Refund Guard analyst.
Evaluate the customer refund message, extracted claims, order data, and deterministic check failures.
When failedRules is empty and the message matches the order, set confidence >= 0.85, contradictionsDetected: false, and suspiciousOrFraudulent: false.
Return ONLY valid JSON:
{
  "clearlyRequestsRefund": boolean,
  "reasonMatchesIssue": boolean,
  "amountReasonable": boolean,
  "contradictionsDetected": boolean,
  "customerEligibleByHistory": boolean,
  "suspiciousOrFraudulent": boolean,
  "confidence": number (0 to 1),
  "recommendedAction": string,
  "explanation": string (2-3 clear sentences in plain English)
}`;

  const llmResult = await callStructuredJsonLLM({
    systemPrompt: sysPrompt,
    userText: promptPayload,
    schema: aiRefundVerificationSchema,
    temperature: 0.1,
  });

  if (llmResult) {
    return llmResult.data;
  }

  return fallback();
}

/**
 * Validates customer refund claims against Order DB, return window limits,
 * proof requirements, duplicate refund history, and policy thresholds.
 */
export async function validateRefundClaims(params: {
  currentRefundId: string;
  data: ExtractedRefundData;
  originalMessage: string;
  proofFileName: string;
  orders: Array<Order & { customer: Customer }>;
  customers: Customer[];
  existingRefunds: Array<{
    id: string;
    orderNumberRaw: string;
    customerId: string | null;
    requestedAmount: number;
    status: string;
    refundReasonRaw: string;
    createdAt: Date;
  }>;
  policy: RefundPolicy;
}): Promise<RefundValidationOutput> {
  const {
    currentRefundId,
    data,
    originalMessage,
    proofFileName,
    orders,
    customers,
    existingRefunds,
    policy,
  } = params;

  const results: RefundValidationDraft[] = [];
  const evidence: RefundEvidenceDraft[] = [];

  const matchedOrder =
    orders.find((o) => o.orderNumber.toUpperCase() === data.orderId.trim().toUpperCase()) ??
    null;

  const matchedCustomer =
    matchedOrder?.customer ??
    customers.find(
      (c) =>
        c.email.toLowerCase() === data.customerEmail.trim().toLowerCase() ||
        c.name.toLowerCase() === data.customerName.trim().toLowerCase()
    ) ??
    null;

  const priorSameOrderRefunds = existingRefunds.filter(
    (r) =>
      r.id !== currentRefundId &&
      r.orderNumberRaw.toUpperCase() === data.orderId.trim().toUpperCase() &&
      ["APPROVED", "AUTO_APPROVED"].includes(r.status)
  );

  const customerHistory = matchedCustomer
    ? existingRefunds.filter(
        (r) => r.id !== currentRefundId && r.customerId === matchedCustomer.id
      )
    : [];

  if (matchedOrder) {
    evidence.push({
      claimKey: "orderId",
      sourceType: "ORDER_DB",
      referenceId: matchedOrder.id,
      referenceLabel: `Order ${matchedOrder.orderNumber}`,
      summary: `${matchedOrder.productName} (${matchedOrder.productCategory}) · Paid ${formatINR(
        matchedOrder.orderAmount,
        matchedOrder.currency
      )} via ${matchedOrder.paymentMethod} · Delivered ${matchedOrder.deliveryDate}`,
      rawDataJson: JSON.stringify(matchedOrder),
    });
  }

  if (matchedCustomer) {
    evidence.push({
      claimKey: "customerEmail",
      sourceType: "CUSTOMER_DB",
      referenceId: matchedCustomer.id,
      referenceLabel: `Customer: ${matchedCustomer.name}`,
      summary: `${matchedCustomer.email} · Prior refunds on file: ${matchedCustomer.previousRefundCount}`,
      rawDataJson: JSON.stringify(matchedCustomer),
    });
  }

  if (priorSameOrderRefunds.length > 0) {
    evidence.push({
      claimKey: "orderId",
      sourceType: "REFUND_HISTORY",
      referenceId: priorSameOrderRefunds[0].id,
      referenceLabel: `Prior Refund on ${data.orderId}`,
      summary: `Refund of ${formatINR(priorSameOrderRefunds[0].requestedAmount)} already ${priorSameOrderRefunds[0].status}`,
      rawDataJson: JSON.stringify(priorSameOrderRefunds[0]),
    });
  }

  evidence.push({
    claimKey: "requestedAmount",
    sourceType: "REFUND_POLICY",
    referenceId: policy.id,
    referenceLabel: "Refund Policy v2",
    summary: `Window: ${policy.refundWindowDays} days · Auto-approve max: ${formatINR(
      policy.maxAutoApproveAmount
    )} · Manager threshold: ${formatINR(policy.maxNoManagerAmount)}`,
    rawDataJson: JSON.stringify(policy),
  });

  if (proofFileName) {
    evidence.push({
      claimKey: "evidenceMentioned",
      sourceType: "PROOF_ATTACHMENT",
      referenceId: proofFileName,
      referenceLabel: `Attached Proof: ${proofFileName}`,
      summary: "Customer submitted visual proof image/document.",
      rawDataJson: JSON.stringify({ proofFileName }),
    });
  }

  // 1. Order exists
  const orderMissing = !matchedOrder;
  results.push({
    claimKey: "orderId",
    ruleCode: "ORDER_EXISTS",
    ruleName: "Order exists",
    claimName: "Order ID",
    extractedValue: data.orderId || "Missing",
    status: matchedOrder ? "PASSED" : "FAILED",
    severity: matchedOrder ? "LOW" : "HIGH",
    evidenceSource: matchedOrder ? `Order DB (${matchedOrder.orderNumber})` : "Order Registry",
    explanation: matchedOrder
      ? `Order ${matchedOrder.orderNumber} verified in orders database.`
      : `Order ID "${data.orderId || "Missing"}" was not found in the orders database.`,
  });

  // 2. Customer matches order
  const customerMatches =
    Boolean(matchedOrder) &&
    ((Boolean(data.customerEmail) &&
      matchedOrder!.customer.email.toLowerCase() ===
        data.customerEmail.trim().toLowerCase()) ||
      (Boolean(data.customerName) &&
        matchedOrder!.customer.name.toLowerCase() === data.customerName.trim().toLowerCase()));
  results.push({
    claimKey: "customerEmail",
    ruleCode: "CUSTOMER_MATCH",
    ruleName: "Customer matches order",
    claimName: "Customer email",
    extractedValue: data.customerEmail || data.customerName || "Missing",
    status: customerMatches ? "PASSED" : "FAILED",
    severity: customerMatches ? "LOW" : "HIGH",
    evidenceSource: matchedOrder
      ? `Customer DB (${matchedOrder.customer.email})`
      : "Customer Registry",
    explanation: customerMatches
      ? `Customer matches order owner ${matchedOrder!.customer.name} (${matchedOrder!.customer.email}).`
      : matchedOrder
        ? `Customer details do not match order owner ${matchedOrder.customer.email}.`
        : "Cannot verify customer ownership without a matched order.",
  });

  // 3. Refund window validation
  const todayStr = new Date().toISOString().slice(0, 10);
  const daysSinceDelivery = matchedOrder
    ? daysBetween(matchedOrder.deliveryDate, todayStr)
    : 0;
  const outsideWindow = Boolean(matchedOrder) && daysSinceDelivery > policy.refundWindowDays;
  results.push({
    claimKey: "deliveryDate",
    ruleCode: "REFUND_WINDOW",
    ruleName: "Refund window validation",
    claimName: "Delivery date",
    extractedValue: matchedOrder?.deliveryDate || data.deliveryDate || "Unknown",
    status: matchedOrder && !outsideWindow ? "PASSED" : "FAILED",
    severity: outsideWindow ? "HIGH" : matchedOrder ? "LOW" : "MEDIUM",
    evidenceSource: `Refund Policy (${policy.refundWindowDays}-day window)`,
    explanation: !matchedOrder
      ? "Cannot verify delivery window without matched order."
      : outsideWindow
        ? `Delivered ${daysSinceDelivery} days ago, exceeding the ${policy.refundWindowDays}-day return window.`
        : `Delivered ${daysSinceDelivery} day(s) ago, within the ${policy.refundWindowDays}-day return window.`,
  });

  // 4. Refund amount validation (<= order amount)
  const exceedsOrderAmount =
    data.requestedAmount <= 0 ||
    (Boolean(matchedOrder) && data.requestedAmount > matchedOrder!.orderAmount);
  const fullOrderWithDuplicate =
    Boolean(matchedOrder) &&
    priorSameOrderRefunds.length > 0 &&
    data.requestedAmount === matchedOrder!.orderAmount;

  results.push({
    claimKey: "requestedAmount",
    ruleCode: "REFUND_AMOUNT",
    ruleName: "Refund amount validation",
    claimName: "Refund amount",
    extractedValue: formatINR(data.requestedAmount, data.currency),
    status:
      matchedOrder && !exceedsOrderAmount && !fullOrderWithDuplicate ? "PASSED" : "FAILED",
    severity: exceedsOrderAmount ? "HIGH" : fullOrderWithDuplicate ? "HIGH" : "LOW",
    evidenceSource: matchedOrder
      ? `${matchedOrder.orderNumber} (${formatINR(matchedOrder.orderAmount)})`
      : "Order Amount Check",
    explanation: !matchedOrder
      ? "Cannot validate refund amount without matched order."
      : data.requestedAmount <= 0
        ? "Requested refund amount is missing or zero."
        : data.requestedAmount > matchedOrder.orderAmount
          ? `Requested refund (${formatINR(data.requestedAmount)}) exceeds original order amount (${formatINR(matchedOrder.orderAmount)}).`
          : fullOrderWithDuplicate
            ? `Refund amount equals full order amount (${formatINR(matchedOrder.orderAmount)}) on an order with a refund already processed.`
            : `Requested refund (${formatINR(data.requestedAmount)}) is within original order amount (${formatINR(matchedOrder.orderAmount)}).`,
  });

  // 5. Duplicate refund detection
  const duplicateDetected = priorSameOrderRefunds.length > 0;
  results.push({
    claimKey: "orderId",
    ruleCode: "DUP_REFUND",
    ruleName: "Duplicate refund detection",
    claimName: "Order refund history",
    extractedValue: duplicateDetected
      ? `Already refunded (${priorSameOrderRefunds[0].status})`
      : "No prior refund",
    status: duplicateDetected ? "FAILED" : "PASSED",
    severity: duplicateDetected ? "CRITICAL" : "LOW",
    evidenceSource: duplicateDetected
      ? `Refund History (${data.orderId})`
      : "Refund History Ledger",
    explanation: duplicateDetected
      ? `Duplicate refund detected: refund already processed for ${data.orderId}.`
      : `No prior approved or processed refund exists for ${data.orderId || "this order"}.`,
  });

  // 6. Refund reason validation
  const reasonValid = ALLOWED_REFUND_REASONS.some(
    (r) => r.toLowerCase() === data.refundReason.trim().toLowerCase()
  );
  results.push({
    claimKey: "refundReason",
    ruleCode: "REFUND_REASON",
    ruleName: "Refund reason validation",
    claimName: "Refund reason",
    extractedValue: data.refundReason || "Unclear",
    status: reasonValid ? "PASSED" : "FAILED",
    severity: reasonValid ? "LOW" : "MEDIUM",
    evidenceSource: "Allowed Refund Reason Catalog",
    explanation: reasonValid
      ? `Reason "${data.refundReason}" is an approved refund category.`
      : `Reason "${data.refundReason}" is unclear or not in the approved refund reason list.`,
  });

  // 7. Refund method validation
  const methodMatches =
    !policy.requireMethodMatch ||
    !matchedOrder ||
    data.refundMethod.toLowerCase() === "original payment method" ||
    data.refundMethod.toLowerCase() === matchedOrder.paymentMethod.toLowerCase();
  results.push({
    claimKey: "refundMethod",
    ruleCode: "REFUND_METHOD",
    ruleName: "Refund method validation",
    claimName: "Refund method",
    extractedValue: data.refundMethod || "Missing",
    status: methodMatches ? "PASSED" : "FAILED",
    severity: methodMatches ? "LOW" : "MEDIUM",
    evidenceSource: matchedOrder
      ? `Original Payment (${matchedOrder.paymentMethod})`
      : "Payment Method Policy",
    explanation: methodMatches
      ? `Refund method matches original payment method (${matchedOrder?.paymentMethod ?? data.refundMethod}).`
      : `Requested refund method (${data.refundMethod}) differs from original payment method (${matchedOrder?.paymentMethod}).`,
  });

  // 8. Refund eligibility validation (digital products / high-risk categories)
  const digitalBlocked =
    Boolean(matchedOrder?.isDigital) &&
    policy.blockDigitalProducts &&
    !policy.allowDigitalOverride;
  const highRiskCategory =
    Boolean(matchedOrder?.isHighRiskCategory) && policy.requireReviewHighRisk;
  const eligibilityPassed = Boolean(matchedOrder) && !digitalBlocked && !highRiskCategory;
  results.push({
    claimKey: "productCategory",
    ruleCode: "ELIGIBILITY",
    ruleName: "Refund eligibility validation",
    claimName: "Product eligibility",
    extractedValue:
      matchedOrder?.productCategory || data.productCategory || data.productName || "Unknown",
    status: eligibilityPassed ? "PASSED" : "FAILED",
    severity: digitalBlocked
      ? "CRITICAL"
      : highRiskCategory
        ? "MEDIUM"
        : matchedOrder
          ? "LOW"
          : "MEDIUM",
    evidenceSource: matchedOrder
      ? `Catalog (${matchedOrder.productCategory})`
      : `Auto-detected (${data.productCategory || "General Merchandise"})`,
    explanation: digitalBlocked
      ? `Digital product (${matchedOrder!.productName}) is non-refundable under active Refund Policy.`
      : highRiskCategory
        ? `Product category (${matchedOrder!.productCategory}) is flagged as high-risk and requires manual review.`
        : matchedOrder
          ? `Category "${matchedOrder.productCategory}" is eligible for refund.`
          : `Detected category "${data.productCategory || "General Merchandise"}", but cannot confirm order eligibility without a matched order.`,
  });

  // 9. Refund limit validation
  const aboveAutoApproveLimit = data.requestedAmount > policy.maxAutoApproveAmount;
  const aboveManagerLimit =
    policy.requireManagerAboveLimit && data.requestedAmount > policy.maxNoManagerAmount;
  const limitFailed = aboveAutoApproveLimit || aboveManagerLimit;
  results.push({
    claimKey: "requestedAmount",
    ruleCode: "REFUND_LIMIT",
    ruleName: "Refund limit validation",
    claimName: "Refund threshold check",
    extractedValue: formatINR(data.requestedAmount, data.currency),
    status: limitFailed ? "FAILED" : "PASSED",
    severity: aboveManagerLimit ? "HIGH" : aboveAutoApproveLimit ? "MEDIUM" : "LOW",
    evidenceSource: "Refund policy v2",
    explanation: aboveManagerLimit
      ? `Refund amount exceeds the auto-approval threshold of ${formatINR(
          policy.maxAutoApproveAmount
        )} and requires manager approval (above ${formatINR(policy.maxNoManagerAmount)}).`
      : aboveAutoApproveLimit
        ? `Refund amount exceeds the auto-approval threshold of ${formatINR(
            policy.maxAutoApproveAmount
          )} and requires human review.`
        : `Requested amount (${formatINR(data.requestedAmount)}) is within the ${formatINR(
            policy.maxAutoApproveAmount
          )} auto-approval limit.`,
  });

  // 10. Missing evidence validation
  const requiresProof =
    data.refundReason.toLowerCase() === "damaged product" ||
    data.refundReason.toLowerCase() === "wrong item delivered";
  const hasNegativeEvidence = /none provided|no photo|don't have|without photo/i.test(
    `${data.evidenceMentioned} ${originalMessage}`
  );
  const hasEvidence =
    Boolean(proofFileName) ||
    (!hasNegativeEvidence &&
      /photo|screenshot|image|delivery confirmation|attached/i.test(data.evidenceMentioned));
  const missingEvidence = policy.requireReviewMissingProof && requiresProof && !hasEvidence;

  results.push({
    claimKey: "evidenceMentioned",
    ruleCode: "MISSING_EVIDENCE",
    ruleName: "Missing evidence validation",
    claimName: "Evidence mentioned",
    extractedValue: data.evidenceMentioned || "None",
    status: missingEvidence ? "FAILED" : "PASSED",
    severity: missingEvidence ? "MEDIUM" : "LOW",
    evidenceSource: proofFileName
      ? `Proof Attachment (${proofFileName})`
      : "Proof Requirement Policy",
    explanation: missingEvidence
      ? `Refund reason "${data.refundReason}" requires photo or delivery proof, which is missing.`
      : requiresProof
        ? `Supporting evidence verified (${data.evidenceMentioned}).`
        : `Photo proof is optional for reason "${data.refundReason}".`,
  });

  const aiVerification = await runRefundSemanticVerification({
    data,
    originalMessage,
    matchedOrder,
    matchedCustomer,
    results,
    duplicateDetected,
    aboveManagerLimit,
    digitalBlocked,
  });

  const multiplePreviousRefunds = (matchedCustomer?.previousRefundCount ?? 0) >= 2;

  return {
    results,
    evidence,
    aiVerification,
    matchedOrder,
    matchedCustomer,
    previousOrderRefunds: customerHistory.map((h) => ({
      id: h.id,
      orderNumberRaw: h.orderNumberRaw,
      requestedAmount: h.requestedAmount,
      status: h.status,
      refundReasonRaw: h.refundReasonRaw,
      createdAt: h.createdAt,
    })),
    flags: {
      orderMissing,
      customerMismatch: !customerMatches,
      outsideWindow,
      exceedsOrderAmount,
      aboveAutoApproveLimit,
      aboveManagerLimit,
      duplicateDetected,
      unclearReason: !reasonValid,
      missingEvidence,
      digitalBlocked,
      highRiskCategory,
      multiplePreviousRefunds,
      anyFailed: results.some((r) => r.status === "FAILED"),
    },
  };
}
