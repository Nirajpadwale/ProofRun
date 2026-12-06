import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canReviewRefundAction, getActiveUser } from "@/lib/auth";
import { reviewerDecisionSchema } from "@/lib/schemas";
import { logRefundAuditEvent } from "@/lib/services/refund-audit";
import { revertExternalDecisionOnReview } from "@/lib/services/saas-gateway";
import { formatRoleLabel, RefundStatus } from "@/lib/types";

type RefundDecisionType = "APPROVE" | "REJECT" | "REQUEST_INFORMATION" | "ESCALATE";

const DECISION_CONFIG: Record<
  RefundDecisionType,
  {
    refundStatus: RefundStatus;
    auditResult: string;
    finalResult: string;
  }
> = {
  APPROVE: {
    refundStatus: "APPROVED",
    auditResult: "APPROVED",
    finalResult: "REFUND_APPROVED",
  },
  REJECT: {
    refundStatus: "REJECTED",
    auditResult: "REJECTED",
    finalResult: "REFUND_REJECTED",
  },
  REQUEST_INFORMATION: {
    refundStatus: "INFO_REQUESTED",
    auditResult: "INFO_REQUESTED",
    finalResult: "AWAITING_CUSTOMER_INFO",
  },
  ESCALATE: {
    refundStatus: "ESCALATED",
    auditResult: "ESCALATED",
    finalResult: "ESCALATED_TO_FINANCE_MANAGER",
  },
};

export async function handleRefundReviewerDecision(
  request: Request,
  refundId: string,
  decision: RefundDecisionType
) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const refund = await prisma.refundRequest.findUnique({
      where: { id: refundId },
    });

    if (!refund) {
      return NextResponse.json({ error: "Refund request not found" }, { status: 404 });
    }

    const policy = await prisma.refundPolicy.findUnique({
      where: { organizationId: refund.organizationId },
    });
    const maxNoManagerAmount = policy?.maxNoManagerAmount ?? 5000;

    const permission = canReviewRefundAction({
      role: user.role,
      decision,
      requestedAmount: refund.requestedAmount,
      maxNoManagerAmount,
    });

    if (!permission.allowed) {
      return NextResponse.json({ error: permission.reason }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = reviewerDecisionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const comment = parsed.data.comment.trim();
    const cfg = DECISION_CONFIG[decision];

    const approval = await prisma.refundApproval.create({
      data: {
        refundRequestId: refund.id,
        reviewerId: user.id,
        decision,
        comment,
      },
      include: { reviewer: true },
    });

    const updatedRefund = await prisma.refundRequest.update({
      where: { id: refund.id },
      data: {
        status: cfg.refundStatus,
        reviewedAt: new Date(),
      },
    });

    await logRefundAuditEvent({
      refundRequestId: refund.id,
      actorType: "REVIEWER",
      actorName: `${user.name} (${formatRoleLabel(user.role)})`,
      action: "Human review completed",
      result: cfg.auditResult,
      evidenceReference: comment || refund.orderNumberRaw,
      details: { decision, comment, reviewerId: user.id },
    });

    await logRefundAuditEvent({
      refundRequestId: refund.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Refund Disbursement Gate",
      action: "Final refund decision recorded",
      result: cfg.finalResult,
      evidenceReference: refund.orderNumberRaw,
    });

    await revertExternalDecisionOnReview({
      workflowType: "CUSTOMER_REFUND",
      entityId: refund.id,
      newStatus: cfg.refundStatus,
      reviewerName: user.name,
      comment,
      appliedDetails: {
        orderNumber: refund.orderNumberRaw,
        requestedAmount: refund.requestedAmount,
      },
    });

    return NextResponse.json({
      refundRequest: updatedRefund,
      approval,
      message: `Refund for ${refund.orderNumberRaw} marked as ${cfg.refundStatus.replace(/_/g, " ")}.`,
    });
  } catch (err) {
    console.error("Refund reviewer decision error:", err);
    return NextResponse.json(
      { error: "Failed to record refund decision" },
      { status: 500 }
    );
  }
}
