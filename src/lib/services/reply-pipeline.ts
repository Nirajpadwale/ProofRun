import type { ReplyPolicy } from "@prisma/client";
import { prisma } from "@/lib/db";
import { generateReplyClaims } from "@/lib/services/reply-claim-generator";
import { draftAndExtractCustomerReply } from "@/lib/services/reply-drafter";
import { validateCustomerReply } from "@/lib/services/reply-validator";
import { calculateReplyRiskAndRoute } from "@/lib/services/reply-risk-scorer";
import { logReplyAuditEvent } from "@/lib/services/reply-audit";

export async function getOrCreateDefaultReplyPolicy(
  organizationId: string
): Promise<ReplyPolicy> {
  const existing = await prisma.replyPolicy.findUnique({
    where: { organizationId },
  });
  if (existing) return existing;

  return prisma.replyPolicy.create({
    data: { organizationId },
  });
}

/**
 * Orchestrates the 7-stage Customer Reply Guard pipeline: context -> AI draft -> verify -> score -> outbox -> audit.
 */
export async function processCustomerReplyPipeline(params: {
  organizationId?: string;
  channel: string;
  ticketReference?: string;
  customerName: string;
  customerEmail?: string;
  orderNumber?: string;
  messageText: string;
  attachmentFileName?: string;
  attachmentFilePath?: string;
  attachmentMimeType?: string;
  attachmentText?: string;
  imageInput?: { base64: string; mimeType: string };
  simulatedDraft?: string;
  submittedByName?: string;
}) {
  const org = params.organizationId
    ? await prisma.organization.findUnique({ where: { id: params.organizationId } })
    : await prisma.organization.findFirst();

  if (!org) {
    throw new Error("No organization configured. Please register a company account first.");
  }

  const policy = await getOrCreateDefaultReplyPolicy(org.id);

  // 1-3. Retrieve context, classify, and generate draft reply
  const { draft, context } = await draftAndExtractCustomerReply({
    organizationId: org.id,
    channel: params.channel,
    ticketReference: params.ticketReference ?? "",
    customerName: params.customerName,
    customerEmail: params.customerEmail ?? "",
    orderNumber: params.orderNumber ?? "",
    messageText: params.messageText,
    attachmentText: params.attachmentText,
    imageInput: params.imageInput,
    simulatedDraft: params.simulatedDraft,
  });

  // 4. Create CustomerMessage + CustomerReply + WorkflowRun
  const customerMessage = await prisma.customerMessage.create({
    data: {
      organizationId: org.id,
      customerId: context.customer?.id ?? null,
      orderId: context.order?.id ?? null,
      channel: params.channel,
      ticketReference: params.ticketReference ?? "",
      customerNameRaw: params.customerName || context.customer?.name || "Customer",
      customerEmailRaw: params.customerEmail || context.customer?.email || "",
      orderNumberRaw: params.orderNumber || context.order?.orderNumber || "",
      messageText: params.messageText,
      attachmentFileName: params.attachmentFileName ?? "",
      attachmentFilePath: params.attachmentFilePath ?? "",
      attachmentMimeType: params.attachmentMimeType ?? "",
      category: draft.extracted.replyCategory,
      sentiment: draft.extracted.sentiment,
    },
  });

  const customerReply = await prisma.customerReply.create({
    data: {
      organizationId: org.id,
      customerMessageId: customerMessage.id,
      customerId: context.customer?.id ?? null,
      orderId: context.order?.id ?? null,
      category: draft.extracted.replyCategory,
      customerIssue: draft.extracted.customerIssue,
      requestedAction: draft.extracted.requestedAction,
      draftReply: draft.draftReply,
      tone: draft.extracted.tone,
      sentiment: draft.extracted.sentiment,
      escalationNeeded: draft.extracted.escalationNeeded,
      status: "PROCESSING",
      outboxChannel: params.channel,
    },
  });

  const workflowRun = await prisma.workflowRun.create({
    data: {
      workflowType: "CUSTOMER_REPLY",
      customerReplyId: customerReply.id,
      status: "PROCESSING",
      currentStep: "DRAFT_GENERATED",
      extractorMode: draft.mode,
    },
  });

  await logReplyAuditEvent({
    customerReplyId: customerReply.id,
    actorType: "SYSTEM",
    actorName: params.submittedByName || "ProofRun Reply Intake",
    action: "Customer message received",
    result: "RECORDED",
    evidenceReference: `${params.channel}${params.ticketReference ? ` (${params.ticketReference})` : ""}`,
  });

  await logReplyAuditEvent({
    customerReplyId: customerReply.id,
    actorType: "AI",
    actorName: `ProofRun Reply Drafter (${draft.mode})`,
    action: "Category classified and reply drafted",
    result: "DRAFT_READY",
    evidenceReference: `${draft.extracted.replyCategory} | Sentiment: ${draft.extracted.sentiment}`,
    details: {
      orderNumber: context.order?.orderNumber || "None",
      kbCount: context.kbArticles.length,
    },
  });

  // 5. Generate checkable claims & store evidences
  const claimItems = generateReplyClaims(draft.extracted);
  const createdClaims: Array<{ id: string; claimKey: string }> = [];
  for (const c of claimItems) {
    const created = await prisma.replyClaim.create({
      data: {
        customerReplyId: customerReply.id,
        workflowRunId: workflowRun.id,
        claimKey: c.claimKey,
        claimName: c.claimName,
        extractedValue: c.extractedValue,
        confidence: c.confidence,
      },
    });
    createdClaims.push({ id: created.id, claimKey: created.claimKey });
  }
  const claimIdByKey = new Map(createdClaims.map((c) => [c.claimKey, c.id]));

  const evidencePayload: Array<{
    customerReplyId: string;
    claimId?: string;
    sourceType: string;
    referenceId: string;
    referenceLabel: string;
    summary: string;
    rawDataJson: string;
  }> = [];

  if (context.order) {
    evidencePayload.push({
      customerReplyId: customerReply.id,
      claimId: claimIdByKey.get("order_status_claimed"),
      sourceType: "ORDER_DB",
      referenceId: context.order.id,
      referenceLabel: `Order DB (${context.order.orderNumber})`,
      summary: `Status=${context.order.status}, Product=${context.order.productName}, Amount=₹${context.order.orderAmount.toLocaleString("en-IN")}, Confirmed ETA=${context.order.confirmedDeliveryDate || "NONE"}`,
      rawDataJson: JSON.stringify({
        orderNumber: context.order.orderNumber,
        status: context.order.status,
        confirmedDeliveryDate: context.order.confirmedDeliveryDate,
        deliveryDate: context.order.deliveryDate,
        orderAmount: context.order.orderAmount,
      }),
    });

    if (context.order.refundRequests.length > 0) {
      const latestRefund = context.order.refundRequests[0];
      evidencePayload.push({
        customerReplyId: customerReply.id,
        claimId: claimIdByKey.get("refund_promised"),
        sourceType: "REFUND_HISTORY",
        referenceId: latestRefund.id,
        referenceLabel: `Refund History (${context.order.orderNumber})`,
        summary: `Existing refund ₹${latestRefund.requestedAmount.toLocaleString("en-IN")} — Status: ${latestRefund.status} (${latestRefund.refundReasonRaw})`,
        rawDataJson: JSON.stringify({
          refundId: latestRefund.id,
          requestedAmount: latestRefund.requestedAmount,
          status: latestRefund.status,
          reason: latestRefund.refundReasonRaw,
        }),
      });
    }
  }

  if (context.customer) {
    evidencePayload.push({
      customerReplyId: customerReply.id,
      claimId: claimIdByKey.get("customer_data_mentioned"),
      sourceType: "CUSTOMER_DB",
      referenceId: context.customer.id,
      referenceLabel: `Customer DB (${context.customer.name})`,
      summary: `Verified customer ${context.customer.name} (${context.customer.email})`,
      rawDataJson: JSON.stringify({
        name: context.customer.name,
        email: context.customer.email,
      }),
    });
  }

  if (context.product) {
    evidencePayload.push({
      customerReplyId: customerReply.id,
      claimId: claimIdByKey.get("product_or_order_referenced"),
      sourceType: "PRODUCT_CATALOG",
      referenceId: context.product.id,
      referenceLabel: `Product Catalog (${context.product.sku})`,
      summary: `${context.product.name} — ₹${context.product.price.toLocaleString("en-IN")}, ${context.product.warrantyMonths}m warranty`,
      rawDataJson: JSON.stringify({
        sku: context.product.sku,
        name: context.product.name,
        specs: context.product.specs,
      }),
    });
  }

  for (const kb of context.kbArticles) {
    evidencePayload.push({
      customerReplyId: customerReply.id,
      claimId: claimIdByKey.get("knowledge_base_source"),
      sourceType: "KNOWLEDGE_BASE",
      referenceId: kb.id,
      referenceLabel: `Knowledge Base (${kb.code})`,
      summary: `${kb.title}: ${kb.summary}`,
      rawDataJson: JSON.stringify({
        code: kb.code,
        category: kb.category,
        content: kb.content,
      }),
    });
  }

  evidencePayload.push({
    customerReplyId: customerReply.id,
    claimId: claimIdByKey.get("policy_rule_referenced"),
    sourceType: "REPLY_POLICY",
    referenceId: policy.id,
    referenceLabel: "Reply Guard Policy Rules",
    summary: `Auto-send low risk only: ${policy.autoSendLowRiskOnly ? "Enabled" : "Disabled"}, Block unapproved delivery/refund/discount/PII enabled`,
    rawDataJson: JSON.stringify(policy),
  });

  if (evidencePayload.length > 0) {
    await prisma.replyEvidence.createMany({ data: evidencePayload });
  }

  // 6. Validate claims + run policy/AI checks
  const validation = await validateCustomerReply({
    extracted: draft.extracted,
    draftReply: draft.draftReply,
    messageText: params.messageText,
    ticketReference: params.ticketReference ?? "",
    customerEmail: params.customerEmail || context.customer?.email || "",
    customerName: params.customerName || context.customer?.name || "Customer",
    context,
    policy,
  });

  await prisma.replyValidationResult.createMany({
    data: validation.results.map((r) => ({
      customerReplyId: customerReply.id,
      claimId: claimIdByKey.get(r.claimKey) ?? null,
      ruleCode: r.ruleCode,
      ruleName: r.ruleName,
      claimName: r.claimName,
      extractedValue: r.extractedValue,
      status: r.status,
      severity: r.severity,
      evidenceSource: r.evidenceSource,
      explanation: r.explanation,
    })),
  });

  await logReplyAuditEvent({
    customerReplyId: customerReply.id,
    actorType: "SYSTEM",
    actorName: "ProofRun Policy Validator",
    action: "Validated reply claims against Order DB, Catalog, KB, and Policy",
    result: validation.hasBlockedViolation
      ? "VIOLATIONS_FOUND"
      : validation.requiresHumanReview
        ? "REVIEW_TRIGGERED"
        : "ALL_PASSED",
    evidenceReference: `${validation.results.filter((r) => r.status === "PASSED").length}/14 checks passed`,
    details: { issuesFound: validation.issuesFound },
  });

  // 7. Score risk & route
  const risk = calculateReplyRiskAndRoute({
    extracted: draft.extracted,
    validation,
    policy,
  });

  await prisma.replyRiskAssessment.create({
    data: {
      customerReplyId: customerReply.id,
      score: risk.score,
      level: risk.level,
      breakdownJson: JSON.stringify(risk.breakdown),
      routingDecision: risk.routingDecision,
      aiConfidence: validation.confidence,
      aiSummary: risk.summary,
    },
  });

  const now = new Date();
  const isSent = risk.routingDecision === "SENT";

  const updatedReply = await prisma.customerReply.update({
    where: { id: customerReply.id },
    data: {
      status: risk.routingDecision,
      finalReply: isSent ? draft.draftReply : "",
      suggestedSaferReply: isSent ? "" : validation.suggestedSaferReply,
      sentAt: isSent ? now : null,
      riskScore: risk.score,
      riskLevel: risk.level,
      aiExplanation: validation.aiExplanation,
      issuesFoundJson: JSON.stringify(validation.issuesFound),
      processedAt: now,
    },
  });

  await prisma.workflowRun.update({
    where: { id: workflowRun.id },
    data: {
      status: risk.routingDecision,
      currentStep: "ROUTED",
      completedAt: now,
    },
  });

  await logReplyAuditEvent({
    customerReplyId: customerReply.id,
    actorType: "SYSTEM",
    actorName: "ProofRun Reply Router",
    action: isSent
      ? "Auto-approved and delivered via Outbox"
      : risk.routingDecision === "BLOCKED"
        ? "Blocked unsafe customer reply"
        : "Routed reply for human review",
    result: risk.routingDecision,
    evidenceReference: `Risk Score ${risk.score}/100 (${risk.level})`,
  });

  return prisma.customerReply.findUnique({
    where: { id: updatedReply.id },
    include: {
      customerMessage: true,
      customer: true,
      order: true,
      claims: true,
      evidences: true,
      validationResults: true,
      riskAssessment: true,
      approvals: { include: { reviewer: true } },
      auditEvents: { orderBy: { createdAt: "asc" } },
    },
  });
}
