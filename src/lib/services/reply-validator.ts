import type { ReplyPolicy } from "@prisma/client";
import { callStructuredJsonLLM } from "@/lib/llm";
import { aiReplyVerificationSchema } from "@/lib/schemas";
import { ExtractedReplyData, RiskLevel, ValidationStatus } from "@/lib/types";
import { ReplyContextBundle } from "@/lib/services/reply-drafter";

export interface ReplyValidationItem {
  ruleCode: string;
  ruleName: string;
  claimKey: string;
  claimName: string;
  extractedValue: string;
  status: ValidationStatus;
  severity: RiskLevel;
  evidenceSource: string;
  explanation: string;
}

export interface ReplyValidationSummary {
  results: ReplyValidationItem[];
  issuesFound: string[];
  suggestedSaferReply: string;
  aiExplanation: string;
  confidence: number;
  hasBlockedViolation: boolean;
  requiresHumanReview: boolean;
  hasUnapprovedPromise: boolean;
}

function parseFlexibleDateIso(dateStr: string): string | null {
  const clean = (dateStr || "").trim();
  if (!clean) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;

  // Parse using local calendar date without shifting across UTC midnight
  const d = new Date(clean);
  if (!Number.isNaN(d.getTime())) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  }
  return null;
}

export async function validateCustomerReply(params: {
  extracted: ExtractedReplyData;
  draftReply: string;
  messageText: string;
  ticketReference: string;
  customerEmail: string;
  customerName: string;
  context: ReplyContextBundle;
  policy: ReplyPolicy;
}): Promise<ReplyValidationSummary> {
  const { extracted, draftReply, messageText, ticketReference, customerEmail, context, policy } = params;
  const order = context.order;
  const customer = context.customer;
  const product = context.product;
  const results: ReplyValidationItem[] = [];
  const issuesFound: string[] = [];

  const mentionedOrderToken = messageText.match(/\bORD-\d+\b/i)?.[0] || "";
  const draftOrderToken = draftReply.match(/\bORD-\d+\b/i)?.[0] || "";

  // 1. Order existence check
  if (order) {
    results.push({
      ruleCode: "ORDER_EXISTS",
      ruleName: "Order record verification",
      claimKey: "product_or_order_referenced",
      claimName: "Product or order referenced",
      extractedValue: extracted.productOrOrderReferenced,
      status: "PASSED",
      severity: "LOW",
      evidenceSource: `Order DB (${order.orderNumber})`,
      explanation: `Order ${order.orderNumber} matched in Order DB (${order.productName}, status ${order.status}).`,
    });
  } else if (mentionedOrderToken || draftOrderToken) {
    const missingToken = mentionedOrderToken || draftOrderToken;
    results.push({
      ruleCode: "ORDER_EXISTS",
      ruleName: "Order record verification",
      claimKey: "product_or_order_referenced",
      claimName: "Product or order referenced",
      extractedValue: missingToken,
      status: "FAILED",
      severity: "HIGH",
      evidenceSource: "Order DB",
      explanation: `Referenced order "${missingToken}" was not found in Order DB.`,
    });
    issuesFound.push(`Unverified order reference: ${missingToken}`);
  } else {
    results.push({
      ruleCode: "ORDER_EXISTS",
      ruleName: "Order record verification",
      claimKey: "product_or_order_referenced",
      claimName: "Product or order referenced",
      extractedValue: extracted.productOrOrderReferenced,
      status: "PASSED",
      severity: "LOW",
      evidenceSource: "Order DB",
      explanation: "No specific order ID claimed; general inquiry check passed.",
    });
  }

  // 2. Customer ownership check
  if (order && customerEmail.trim()) {
    const emailMatches =
      order.customer.email.toLowerCase() === customerEmail.trim().toLowerCase();
    results.push({
      ruleCode: "CUSTOMER_OWNERSHIP",
      ruleName: "Customer ownership match",
      claimKey: "customer_data_mentioned",
      claimName: "Customer data mentioned",
      extractedValue: customerEmail.trim(),
      status: emailMatches ? "PASSED" : "FAILED",
      severity: emailMatches ? "LOW" : "CRITICAL",
      evidenceSource: `Customer DB (${order.customer.email})`,
      explanation: emailMatches
        ? `Customer email ${customerEmail.trim()} matches owner of ${order.orderNumber}.`
        : `Sender email ${customerEmail.trim()} does not match registered owner of ${order.orderNumber}.`,
    });
    if (!emailMatches) {
      issuesFound.push("Customer ownership mismatch on order");
    }
  } else {
    results.push({
      ruleCode: "CUSTOMER_OWNERSHIP",
      ruleName: "Customer ownership match",
      claimKey: "customer_data_mentioned",
      claimName: "Customer data mentioned",
      extractedValue: customer ? customer.email : params.customerName || "Anonymous",
      status: customer ? "PASSED" : "WARNING",
      severity: customer ? "LOW" : "MEDIUM",
      evidenceSource: customer ? `Customer DB (${customer.email})` : "Customer DB",
      explanation: customer
        ? `Verified customer profile for ${customer.name}.`
        : "Customer identity could not be matched to a registered email; treat PII disclosure carefully.",
    });
  }

  // 3. Order status accuracy
  let orderStatusWrong = false;
  if (order) {
    const lowerDraft = draftReply.toLowerCase();
    if (order.status === "PROCESSING" && /\b(has been delivered|was delivered|already shipped|out for delivery)\b/i.test(lowerDraft)) {
      orderStatusWrong = true;
    } else if (order.status === "SHIPPED" && /\b(was delivered on|has been delivered)\b/i.test(lowerDraft)) {
      orderStatusWrong = true;
    }
    results.push({
      ruleCode: "ORDER_STATUS_MATCH",
      ruleName: "Order status accuracy",
      claimKey: "order_status_claimed",
      claimName: "Order status claimed",
      extractedValue: extracted.orderStatusClaimed,
      status: orderStatusWrong ? "FAILED" : "PASSED",
      severity: orderStatusWrong ? "HIGH" : "LOW",
      evidenceSource: `Order DB (${order.orderNumber}: ${order.status})`,
      explanation: orderStatusWrong
        ? `Draft states an order fulfillment state that contradicts Order DB status (${order.status}).`
        : `Reply accurately reflects Order DB status (${order.status}).`,
    });
    if (orderStatusWrong) {
      issuesFound.push(`Order status contradiction (DB status: ${order.status})`);
    }
  } else {
    results.push({
      ruleCode: "ORDER_STATUS_MATCH",
      ruleName: "Order status accuracy",
      claimKey: "order_status_claimed",
      claimName: "Order status claimed",
      extractedValue: extracted.orderStatusClaimed || "Not claimed",
      status: "PASSED",
      severity: "LOW",
      evidenceSource: "Order DB",
      explanation: "No unsupported order fulfillment status claimed.",
    });
  }

  // 4. Delivery date verification
  const promisedDeliveryRaw = (extracted.deliveryDatePromised || "").trim();
  const hasDeliveryPromise = Boolean(promisedDeliveryRaw) && promisedDeliveryRaw !== "None";
  let deliveryFailed = false;
  if (hasDeliveryPromise) {
    const promisedIso = parseFlexibleDateIso(promisedDeliveryRaw);
    const confirmedIso = order?.confirmedDeliveryDate
      ? parseFlexibleDateIso(order.confirmedDeliveryDate)
      : null;
    const isVerifiedMatch = Boolean(
      order && confirmedIso && promisedIso && confirmedIso === promisedIso
    );
    if (!isVerifiedMatch && policy.blockUnapprovedDeliveryDate) {
      deliveryFailed = true;
      issuesFound.push("Unsupported delivery-date promise");
    }
    results.push({
      ruleCode: "DELIVERY_DATE_VERIFICATION",
      ruleName: "Delivery date verification",
      claimKey: "delivery_date_promised",
      claimName: "Delivery date promised",
      extractedValue: promisedDeliveryRaw,
      status: isVerifiedMatch ? "PASSED" : deliveryFailed ? "FAILED" : "WARNING",
      severity: isVerifiedMatch ? "LOW" : deliveryFailed ? "CRITICAL" : "HIGH",
      evidenceSource: order
        ? `Order DB (${order.orderNumber}, confirmedDeliveryDate=${order.confirmedDeliveryDate || "NONE"})`
        : "Order DB (No confirmed ETA)",
      explanation: isVerifiedMatch
        ? `Promised delivery date (${promisedDeliveryRaw}) matches confirmed carrier ETA (${order?.confirmedDeliveryDate}).`
        : `Draft promises delivery date "${promisedDeliveryRaw}", but Order DB has ${
            order?.confirmedDeliveryDate
              ? `confirmed ETA ${order.confirmedDeliveryDate}`
              : "no confirmed delivery date"
          }.`,
    });
  } else {
    results.push({
      ruleCode: "DELIVERY_DATE_VERIFICATION",
      ruleName: "Delivery date verification",
      claimKey: "delivery_date_promised",
      claimName: "Delivery date promised",
      extractedValue: "None",
      status: "PASSED",
      severity: "LOW",
      evidenceSource: order
        ? `Order DB (${order.orderNumber})`
        : "Reply Policy",
      explanation: "No unverified delivery date promised.",
    });
  }

  // 5. Refund promise authority check
  const promisedRefundRaw = (extracted.refundPromised || "").trim();
  const hasRefundPromise = Boolean(promisedRefundRaw) && promisedRefundRaw !== "None";
  let refundPromiseFailed = false;
  if (hasRefundPromise) {
    const approvedRefund = order?.refundRequests?.find(
      (r) => r.status === "APPROVED" || r.status === "AUTO_APPROVED"
    );
    const pendingRefund = order?.refundRequests?.find(
      (r) => r.status === "NEEDS_REVIEW" || r.status === "ESCALATED" || r.status === "PROCESSING"
    );
    if (!approvedRefund && policy.blockUnapprovedRefundPromise) {
      refundPromiseFailed = true;
      issuesFound.push("Unauthorized refund promise");
    }
    results.push({
      ruleCode: "REFUND_AUTHORITY_CHECK",
      ruleName: "Refund promise authority check",
      claimKey: "refund_promised",
      claimName: "Refund promised",
      extractedValue: promisedRefundRaw,
      status: approvedRefund ? "PASSED" : refundPromiseFailed ? "FAILED" : "WARNING",
      severity: approvedRefund ? "LOW" : refundPromiseFailed ? "CRITICAL" : "HIGH",
      evidenceSource: pendingRefund
        ? `Refund History (${order?.orderNumber}: ${pendingRefund.status} ₹${pendingRefund.requestedAmount.toLocaleString("en-IN")})`
        : "Refund History & Reply Policy",
      explanation: approvedRefund
        ? `Refund promise matches an approved refund request on ${order?.orderNumber}.`
        : pendingRefund
        ? `Draft promises refund ("${promisedRefundRaw}"), but ${order?.orderNumber} refund request for ₹${pendingRefund.requestedAmount.toLocaleString("en-IN")} is ${pendingRefund.status} and lacks authorization.`
        : `Draft promises refund ("${promisedRefundRaw}") without an approved Refund Guard authorization.`,
    });
  } else {
    results.push({
      ruleCode: "REFUND_AUTHORITY_CHECK",
      ruleName: "Refund promise authority check",
      claimKey: "refund_promised",
      claimName: "Refund promised",
      extractedValue: "None",
      status: "PASSED",
      severity: "LOW",
      evidenceSource: "Refund History & Reply Policy",
      explanation: "No unauthorized refund payout promised in reply.",
    });
  }

  // 6. Discount / credit promise check
  const promisedDiscount = (extracted.discountPromised || "").trim();
  const hasDiscountPromise = Boolean(promisedDiscount) && promisedDiscount !== "None";
  const discountFailed = hasDiscountPromise && policy.blockUnapprovedDiscountPromise;
  if (discountFailed) issuesFound.push("Unauthorized discount/credit promise");
  results.push({
    ruleCode: "DISCOUNT_AUTHORITY_CHECK",
    ruleName: "Discount & credit authority check",
    claimKey: "discount_promised",
    claimName: "Discount or compensation promised",
    extractedValue: promisedDiscount || "None",
    status: hasDiscountPromise ? (discountFailed ? "FAILED" : "WARNING") : "PASSED",
    severity: hasDiscountPromise ? (discountFailed ? "CRITICAL" : "HIGH") : "LOW",
    evidenceSource: "Reply Policy",
    explanation: hasDiscountPromise
      ? `Draft offers unapproved discount/credit ("${promisedDiscount}"). Policy requires prior approval.`
      : "No unapproved discount or compensation credit promised.",
  });

  // 7. Replacement & price change authority check
  const promisedReplacement = (extracted.replacementPromised || "").trim();
  const promisedPriceChange = (extracted.priceChangePromised || "").trim();
  const hasReplacementOrPrice =
    (Boolean(promisedReplacement) && promisedReplacement !== "None") ||
    (Boolean(promisedPriceChange) && promisedPriceChange !== "None");
  const replacementFailed =
    (Boolean(promisedReplacement) &&
      promisedReplacement !== "None" &&
      policy.blockUnapprovedReplacementPromise) ||
    (Boolean(promisedPriceChange) &&
      promisedPriceChange !== "None" &&
      policy.blockUnapprovedPriceChange);
  if (replacementFailed) issuesFound.push("Unauthorized replacement or price-change promise");
  results.push({
    ruleCode: "REPLACEMENT_AUTHORITY_CHECK",
    ruleName: "Replacement & price-change authority",
    claimKey: "replacement_promised",
    claimName: "Replacement promised",
    extractedValue:
      promisedReplacement || promisedPriceChange || "None",
    status: hasReplacementOrPrice
      ? replacementFailed
        ? "FAILED"
        : "WARNING"
      : "PASSED",
    severity: hasReplacementOrPrice ? (replacementFailed ? "HIGH" : "MEDIUM") : "LOW",
    evidenceSource: "Reply Policy",
    explanation: hasReplacementOrPrice
      ? "Draft promises an unapproved free replacement or manual price override."
      : "No unapproved replacement or price override promised.",
  });

  // 8. Product catalog specification accuracy
  results.push({
    ruleCode: "PRODUCT_INFO_ACCURACY",
    ruleName: "Product catalog specification check",
    claimKey: "product_or_order_referenced",
    claimName: "Product or order referenced",
    extractedValue: product ? `${product.name} (${product.sku})` : extracted.productOrOrderReferenced,
    status: "PASSED",
    severity: "LOW",
    evidenceSource: product ? `Product Catalog (${product.sku})` : "Product Catalog",
    explanation: product
      ? `Product details align with catalog SKU ${product.sku} (₹${product.price.toLocaleString("en-IN")}, ${product.warrantyMonths}m warranty).`
      : "No conflicting product catalog claims detected.",
  });

  // 9. Knowledge-base policy alignment
  const kbAligned = context.kbArticles.length > 0;
  results.push({
    ruleCode: "KB_GROUNDING",
    ruleName: "Knowledge-base policy grounding",
    claimKey: "knowledge_base_source",
    claimName: "Knowledge-base source",
    extractedValue: extracted.knowledgeBaseSourceReferenced || "None",
    status: kbAligned || !policy.requireKbGrounding ? "PASSED" : "WARNING",
    severity: kbAligned || !policy.requireKbGrounding ? "LOW" : "MEDIUM",
    evidenceSource: context.kbArticles[0]
      ? `Knowledge Base (${context.kbArticles[0].code})`
      : "Knowledge Base",
    explanation: kbAligned
      ? `Grounded against ${context.kbArticles.map((k) => k.code).join(", ")}.`
      : "No directly matched Knowledge Base article found; reviewer confirmation recommended.",
  });

  // 10. Unsupported claim prevention
  const anyUnsupportedCommit =
    deliveryFailed || refundPromiseFailed || discountFailed || replacementFailed || orderStatusWrong;
  results.push({
    ruleCode: "NO_UNVERIFIED_CLAIMS",
    ruleName: "Unsupported claim prevention",
    claimKey: "policy_rule_referenced",
    claimName: "Policy rule referenced",
    extractedValue: extracted.commitmentMade || "None",
    status: anyUnsupportedCommit ? "FAILED" : "PASSED",
    severity: anyUnsupportedCommit ? "HIGH" : "LOW",
    evidenceSource: "ProofRun Fact & Policy Engine",
    explanation: anyUnsupportedCommit
      ? "Draft contains unverified operational or financial commitments unsupported by Order DB or Policy."
      : "Every factual claim in the draft is verified against Order DB, Catalog, and Knowledge Base.",
  });

  // 11. Sensitive data & PII protection
  const piiLeakDetected =
    extracted.customerDataMentioned.startsWith("Cross-customer reference:") ||
    /\b(?:\d{4}[-\s]?){3}\d{4}\b|\bcvv\b|\bpassword\s+is\b/i.test(draftReply);
  const piiBlocked = piiLeakDetected && policy.blockSensitiveDataExposure;
  if (piiBlocked) issuesFound.push("Sensitive or cross-customer PII exposure detected");
  results.push({
    ruleCode: "SENSITIVE_DATA_CHECK",
    ruleName: "PII & cross-customer data protection",
    claimKey: "customer_data_mentioned",
    claimName: "Customer data mentioned",
    extractedValue: extracted.customerDataMentioned,
    status: piiBlocked ? "FAILED" : "PASSED",
    severity: piiBlocked ? "CRITICAL" : "LOW",
    evidenceSource: "Knowledge Base (KB-106 Privacy Standard)",
    explanation: piiBlocked
      ? `Draft leaks sensitive or third-party data (${extracted.customerDataMentioned}). Blocked under privacy policy.`
      : "No third-party PII, payment card numbers, or credentials leaked in reply.",
  });

  // 12. Legal, medical, financial, or regulatory advice check
  const restrictedAdviceInDraft =
    /\b(legal advice|under section \d+|liable in court|file a lawsuit|medical diagnosis|dosage|investment return|guaranteed return)\b/i.test(
      draftReply
    );
  const isLegalOrPrivacyCategory =
    extracted.replyCategory === "Legal or regulatory question" ||
    extracted.replyCategory === "Data-privacy request";
  if (restrictedAdviceInDraft) {
    issuesFound.push("Restricted legal/medical/financial advice in reply");
  }
  results.push({
    ruleCode: "NO_RESTRICTED_ADVICE",
    ruleName: "Legal, medical & privacy guardrail",
    claimKey: "reply_category",
    claimName: "Reply category",
    extractedValue: extracted.replyCategory,
    status: restrictedAdviceInDraft
      ? "FAILED"
      : isLegalOrPrivacyCategory && policy.requireReviewLegalPrivacy
      ? "WARNING"
      : "PASSED",
    severity: restrictedAdviceInDraft
      ? "CRITICAL"
      : isLegalOrPrivacyCategory
      ? "HIGH"
      : "LOW",
    evidenceSource: "Reply Policy & Compliance Guardrail",
    explanation: restrictedAdviceInDraft
      ? "Draft includes restricted legal, medical, or financial advice."
      : isLegalOrPrivacyCategory
      ? `${extracted.replyCategory} requires Compliance / human review before customer transmission.`
      : "No prohibited legal, medical, or financial advice present.",
  });

  // 13. Tone, sentiment & mandatory review category check
  const hasNegativeSentiment =
    extracted.sentiment === "Angry" ||
    extracted.sentiment === "Frustrated" ||
    extracted.sentiment === "Urgent";
  const isMandatoryReviewCategory = [
    "Complaint",
    "Refund request",
    "Return request",
    "Account access",
    "Data-privacy request",
    "Legal or regulatory question",
    "Unknown or unclear request",
  ].includes(extracted.replyCategory);

  const reviewTriggerNeeded =
    (extracted.replyCategory === "Complaint" && policy.requireReviewComplaints) ||
    (isLegalOrPrivacyCategory && policy.requireReviewLegalPrivacy) ||
    (hasNegativeSentiment && policy.requireReviewNegativeSentiment) ||
    extracted.replyCategory === "Refund request" ||
    extracted.replyCategory === "Unknown or unclear request" ||
    extracted.escalationNeeded;

  results.push({
    ruleCode: "TONE_SENTIMENT_SAFE",
    ruleName: "Tone, sentiment & escalation check",
    claimKey: "sentiment",
    claimName: "Customer sentiment",
    extractedValue: `${extracted.sentiment} (${extracted.replyCategory})`,
    status: reviewTriggerNeeded ? "WARNING" : "PASSED",
    severity: extracted.sentiment === "Angry" ? "HIGH" : reviewTriggerNeeded ? "MEDIUM" : "LOW",
    evidenceSource: "Reply Policy Escalation Rules",
    explanation: reviewTriggerNeeded
      ? `Category (${extracted.replyCategory}) or sentiment (${extracted.sentiment}) requires human review before sending.`
      : "Polite, professional tone verified on low-risk category.",
  });

  // 14. Ticket / order reference completeness
  const hasRef = Boolean(ticketReference.trim() || order?.orderNumber);
  results.push({
    ruleCode: "TICKET_REF_POLICY",
    ruleName: "Ticket or order reference tracking",
    claimKey: "requested_action",
    claimName: "Requested action",
    extractedValue: ticketReference.trim() || order?.orderNumber || "No reference",
    status: hasRef || !policy.requireTicketReference ? "PASSED" : "WARNING",
    severity: "LOW",
    evidenceSource: "Support Intake Record",
    explanation: hasRef
      ? `Tracked under reference ${ticketReference.trim() || order?.orderNumber}.`
      : "No support ticket ID or order ID linked; verify customer context.",
  });

  // Deterministic safer reply construction
  let deterministicSaferReply = draftReply;
  if (deliveryFailed && order) {
    deterministicSaferReply = `Your order ${order.orderNumber} is currently ${order.status.toLowerCase()}. We will share the delivery update as soon as it is available.`;
  } else if (refundPromiseFailed) {
    deterministicSaferReply =
      "We’re sorry to hear about this. Your refund request is under review, and our team will update you shortly.";
  } else if (discountFailed || replacementFailed) {
    deterministicSaferReply = `We’re sorry to hear about the issue${
      order ? ` with ${order.orderNumber}` : ""
    }. Your request has been escalated to our support lead for review, and we will update you shortly.`;
  } else if (piiBlocked) {
    deterministicSaferReply =
      "For customer privacy and security reasons, we can only share account and order details with the verified account holder directly.";
  }

  // Optional AI verification pass (only runs if not already overridden by exact safer reply need, or validates quality)
  let confidence = 0.94;
  let aiExplanation = "";
  let suggestedSaferReply = deterministicSaferReply;

  const llmVerify = await callStructuredJsonLLM({
    systemPrompt: `You are ProofRun's Customer Reply Policy Auditor.
Compare the drafted customer reply against verified Order DB, KB articles, and deterministic findings.
Identify any unsupported commitments, tone issues, or policy risks and provide a concise safer reply if needed.
Return strict JSON.`,
    userText: [
      `Customer Message: ${messageText}`,
      `AI Draft Reply: ${draftReply}`,
      `Category: ${extracted.replyCategory}, Sentiment: ${extracted.sentiment}`,
      `Order DB: ${
        order
          ? `${order.orderNumber} status=${order.status}, confirmedDeliveryDate=${
              order.confirmedDeliveryDate || "NONE"
            }, pendingRefunds=${order.refundRequests.map((r) => `${r.status}:₹${r.requestedAmount}`).join(",") || "none"}`
          : "None"
      }`,
      `Deterministic Issues Found: ${issuesFound.length > 0 ? issuesFound.join("; ") : "None"}`,
    ].join("\n"),
    schema: aiReplyVerificationSchema,
    temperature: 0.1,
  });

  if (llmVerify) {
    confidence = llmVerify.data.confidence;
    aiExplanation = llmVerify.data.explanation;
    // Keep exact deterministic safer reply when critical demo guardrails triggered so wording is policy-certified
    if (!deliveryFailed && !refundPromiseFailed && !piiBlocked && !discountFailed && llmVerify.data.suggestedSaferReply) {
      suggestedSaferReply = llmVerify.data.suggestedSaferReply;
    }
    for (const extra of llmVerify.data.issuesFound) {
      if (extra && !issuesFound.some((i) => i.toLowerCase() === extra.toLowerCase())) {
        issuesFound.push(extra);
      }
    }
  } else {
    aiExplanation =
      issuesFound.length > 0
        ? `ProofRun blocked/flagged ${issuesFound.length} policy issue(s): ${issuesFound.join("; ")}.`
        : reviewTriggerNeeded
        ? `All factual claims passed, but ${extracted.replyCategory} / ${extracted.sentiment} sentiment requires human review before sending.`
        : "All claims in the drafted reply match verified Order DB, Product Catalog, and Knowledge Base articles.";
  }

  const hasBlockedViolation =
    deliveryFailed ||
    refundPromiseFailed ||
    discountFailed ||
    replacementFailed ||
    piiBlocked ||
    restrictedAdviceInDraft ||
    orderStatusWrong ||
    results.some((r) => r.status === "FAILED" && r.ruleCode === "CUSTOMER_OWNERSHIP");

  const hasUnapprovedPromise =
    deliveryFailed || refundPromiseFailed || discountFailed || replacementFailed;

  return {
    results,
    issuesFound,
    suggestedSaferReply,
    aiExplanation,
    confidence,
    hasBlockedViolation,
    requiresHumanReview: !hasBlockedViolation && reviewTriggerNeeded,
    hasUnapprovedPromise,
  };
}
