import { prisma } from "@/lib/db";
import { canReviewReplyAction } from "@/lib/auth";
import { UserRole } from "@/lib/types";
import { logReplyAuditEvent } from "@/lib/services/reply-audit";
import { retrieveReplyContext } from "@/lib/services/reply-drafter";
import { validateCustomerReply } from "@/lib/services/reply-validator";
import { calculateReplyRiskAndRoute } from "@/lib/services/reply-risk-scorer";
import { getOrCreateDefaultReplyPolicy } from "@/lib/services/reply-pipeline";
import { revertExternalDecisionOnReview } from "@/lib/services/saas-gateway";

export type ReplyReviewerDecision =
  "APPROVE_SEND" | "EDIT_SEND" | "REJECT" | "REQUEST_REVISION" | "ESCALATE";

export async function executeReplyReviewerAction(params: {
  customerReplyId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  decision: ReplyReviewerDecision;
  finalReplyText?: string;
  comment?: string;
}) {
  const existing = await prisma.customerReply.findUnique({
    where: { id: params.customerReplyId },
    include: {
      customerMessage: true,
      customer: true,
      order: { include: { customer: true, refundRequests: true } },
      validationResults: true,
      claims: true,
    },
  });

  if (!existing) {
    return { ok: false as const, status: 404, error: "Customer reply record not found." };
  }

  const candidateText =
    params.decision === "EDIT_SEND"
      ? (params.finalReplyText ?? "").trim()
      : existing.draftReply;

  // Check for policy safety if trying to send (APPROVE_SEND or EDIT_SEND)
  let recheckSummary: Awaited<ReturnType<typeof validateCustomerReply>> | null = null;
  if (params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND") {
    if (!candidateText || candidateText.length < 5) {
      return {
        ok: false as const,
        status: 400,
        error: "Final reply text must be at least 5 characters before sending.",
      };
    }

    const policy = await getOrCreateDefaultReplyPolicy(existing.organizationId);
    const context = await retrieveReplyContext({
      organizationId: existing.organizationId,
      messageText: existing.customerMessage.messageText,
      orderNumber: existing.customerMessage.orderNumberRaw,
      customerEmail: existing.customerMessage.customerEmailRaw,
      customerName: existing.customerMessage.customerNameRaw,
    });

    // Rebuild ExtractedReplyData accurately against candidateText
    const dateMatch =
      candidateText.match(
        /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4})\b/i
      )?.[0] ?? "";
    const hasDeliveryPhrase =
      Boolean(dateMatch) &&
      /\b(arrive|deliver|delivery|reach|expected|shipped on)\b/i.test(candidateText);
    const refundPromise =
      candidateText.match(
        /\b(?:will|can|shall|'ll)\s+(?:immediately\s+)?(?:issue|process|send|refund|credit)\b|\brefund\s+(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d+)?\s*(?:immediately|right away|today|approved)?\b|\bimmediate\s+refund\b/i
      )?.[0] ?? "";
    const discountPromise =
      candidateText.match(
        /\b(?:offer|give|apply|send|provide|will\s+(?:give|offer|apply|credit))\b[^.\n]{0,60}(?:\d+\s*%\s*(?:off|discount)|₹\s*[\d,]+\s*(?:off|discount|credit|voucher|coupon)|store\s+credit|coupon|discount)\b/i
      )?.[0] ?? "";
    const replacementPromise =
      candidateText.match(
        /\b(?:will|shall|'ll)\s+(?:immediately\s+)?(?:ship|send|issue|dispatch)\s+(?:a\s+)?(?:free\s+|instant\s+|new\s+)?replacement\b/i
      )?.[0] ?? "";

    const claimVal = (key: string) =>
      existing.claims.find((c) => c.claimKey === key)?.extractedValue ?? "";

    const candidateExtracted = {
      customerIssue: existing.customerIssue,
      requestedAction: existing.requestedAction,
      replyCategory: existing.category,
      productOrOrderReferenced:
        claimVal("product_or_order_referenced") || context.order?.orderNumber || "None",
      orderStatusClaimed:
        claimVal("order_status_claimed") || context.order?.status || "Not specified",
      deliveryDatePromised: hasDeliveryPhrase ? dateMatch : "",
      refundPromised: refundPromise,
      discountPromised: discountPromise,
      replacementPromised: replacementPromise,
      priceChangePromised: "",
      policyRuleReferenced: claimVal("policy_rule_referenced") || "Standard Reply Policy",
      knowledgeBaseSourceReferenced: claimVal("knowledge_base_source") || "KB-101",
      customerDataMentioned:
        context.customer?.email || existing.customerMessage.customerNameRaw || "None",
      tone: existing.tone,
      sentiment: existing.sentiment,
      escalationNeeded: existing.escalationNeeded,
      commitmentMade:
        [
          hasDeliveryPhrase ? `Delivery: ${dateMatch}` : "",
          refundPromise ? `Refund: ${refundPromise}` : "",
          discountPromise ? `Discount: ${discountPromise}` : "",
        ]
          .filter(Boolean)
          .join("; ") || "None",
    };

    recheckSummary = await validateCustomerReply({
      extracted: candidateExtracted,
      draftReply: candidateText,
      messageText: existing.customerMessage.messageText,
      ticketReference: existing.customerMessage.ticketReference,
      customerEmail: existing.customerMessage.customerEmailRaw,
      customerName: existing.customerMessage.customerNameRaw,
      context,
      policy,
    });

    const roleCheck = canReviewReplyAction({
      role: params.reviewerRole,
      decision: params.decision,
      hasUnapprovedPromise: recheckSummary.hasUnapprovedPromise,
    });

    if (!roleCheck.allowed) {
      return {
        ok: false as const,
        status: 403,
        error: roleCheck.reason || "Unauthorized reply reviewer action.",
      };
    }

    if (recheckSummary.hasBlockedViolation) {
      return {
        ok: false as const,
        status: 422,
        error:
          params.decision === "APPROVE_SEND"
            ? `Cannot Approve & Send a reply with policy violations (${recheckSummary.issuesFound.join(
                "; "
              )}). Use "Use Suggested Safer Reply" and "Edit and Send" instead.`
            : `Edited reply still violates Reply Guard policy (${recheckSummary.issuesFound.join(
                "; "
              )}). Please remove the unapproved promise or use the suggested safer reply.`,
      };
    }

    // Re-score edited/approved safe reply for audit consistency
    if (params.decision === "EDIT_SEND") {
      const updatedRisk = calculateReplyRiskAndRoute({
        extracted: candidateExtracted,
        validation: recheckSummary,
        policy,
      });

      await prisma.replyValidationResult.deleteMany({
        where: { customerReplyId: existing.id },
      });
      await prisma.replyValidationResult.createMany({
        data: recheckSummary.results.map((r) => ({
          customerReplyId: existing.id,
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

      await prisma.replyRiskAssessment.upsert({
        where: { customerReplyId: existing.id },
        update: {
          score: updatedRisk.score,
          level: updatedRisk.level,
          breakdownJson: JSON.stringify(updatedRisk.breakdown),
          routingDecision: "SENT",
          aiSummary: `Edited reply verified against policy rules (${updatedRisk.score}/100, ${updatedRisk.level}) and marked Sent.`,
        },
        create: {
          customerReplyId: existing.id,
          score: updatedRisk.score,
          level: updatedRisk.level,
          breakdownJson: JSON.stringify(updatedRisk.breakdown),
          routingDecision: "SENT",
          aiConfidence: recheckSummary.confidence,
          aiSummary: `Edited reply verified against policy rules (${updatedRisk.score}/100, ${updatedRisk.level}) and marked Sent.`,
        },
      });
    }
  } else {
    const roleCheck = canReviewReplyAction({
      role: params.reviewerRole,
      decision: params.decision,
      hasUnapprovedPromise: false,
    });
    if (!roleCheck.allowed) {
      return {
        ok: false as const,
        status: 403,
        error: roleCheck.reason || "Unauthorized reply reviewer action.",
      };
    }
  }

  const nextStatus =
    params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND"
      ? "SENT"
      : params.decision === "REJECT"
        ? "REJECTED"
        : params.decision === "REQUEST_REVISION"
          ? "REVISION_REQUESTED"
          : "ESCALATED";

  const now = new Date();
  await prisma.replyApproval.create({
    data: {
      customerReplyId: existing.id,
      reviewerId: params.reviewerId,
      decision: params.decision,
      finalReplyText:
        params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND"
          ? candidateText
          : "",
      comment: params.comment ?? "",
    },
  });

  await prisma.customerReply.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      finalReply:
        params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND"
          ? candidateText
          : existing.finalReply,
      sentAt:
        params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND"
          ? now
          : existing.sentAt,
      reviewedAt: now,
      ...(params.decision === "EDIT_SEND"
        ? {
            issuesFoundJson: JSON.stringify(recheckSummary?.issuesFound ?? []),
            aiExplanation:
              recheckSummary?.aiExplanation ||
              "Edited reply passed ProofRun verification checks before delivery.",
          }
        : {}),
    },
  });

  await prisma.workflowRun.updateMany({
    where: { customerReplyId: existing.id },
    data: { status: nextStatus, completedAt: now },
  });

  const actionLabel =
    params.decision === "APPROVE_SEND"
      ? "Approved draft and marked Sent via Outbox"
      : params.decision === "EDIT_SEND"
        ? "Edited reply, verified safety checks, and marked Sent via Outbox"
        : params.decision === "REJECT"
          ? "Rejected AI draft reply"
          : params.decision === "REQUEST_REVISION"
            ? "Requested revision of AI draft reply"
            : "Escalated customer reply case";

  await logReplyAuditEvent({
    customerReplyId: existing.id,
    actorType: "REVIEWER",
    actorName: `${params.reviewerName} (${params.reviewerRole})`,
    action: actionLabel,
    result: nextStatus,
    evidenceReference: params.comment || existing.outboxChannel,
    details: {
      decision: params.decision,
      sentChannel: existing.outboxChannel,
    },
  });

  await revertExternalDecisionOnReview({
    workflowType: "CUSTOMER_REPLY",
    entityId: existing.id,
    newStatus: nextStatus,
    reviewerName: params.reviewerName,
    comment: params.comment,
    appliedDetails: {
      finalReply:
        params.decision === "APPROVE_SEND" || params.decision === "EDIT_SEND"
          ? candidateText
          : "",
      outboxChannel: existing.outboxChannel,
    },
  });

  const updated = await prisma.customerReply.findUnique({
    where: { id: existing.id },
    include: {
      customerMessage: true,
      customer: true,
      order: true,
      claims: true,
      evidences: true,
      validationResults: true,
      riskAssessment: true,
      approvals: { include: { reviewer: true }, orderBy: { createdAt: "desc" } },
      auditEvents: { orderBy: { createdAt: "asc" } },
    },
  });

  return { ok: true as const, status: 200, reply: updated };
}
