import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canPerformReviewerAction, getActiveUser } from "@/lib/auth";
import { reviewerDecisionSchema } from "@/lib/schemas";
import { logAuditEvent } from "@/lib/services/audit";
import { revertExternalDecisionOnReview } from "@/lib/services/saas-gateway";
import { InvoiceStatus, UserRole } from "@/lib/types";

type DecisionType = "APPROVE" | "REJECT" | "REQUEST_CORRECTION" | "ESCALATE";

const DECISION_CONFIG: Record<
  DecisionType,
  {
    invoiceStatus: InvoiceStatus;
    requestStatus: string;
    auditAction: string;
    auditResult: string;
    finalAction: string;
    finalResult: string;
  }
> = {
  APPROVE: {
    invoiceStatus: "APPROVED",
    requestStatus: "APPROVED",
    auditAction: "Human review completed",
    auditResult: "APPROVED",
    finalAction: "Final action executed",
    finalResult: "PAYMENT_APPROVED",
  },
  REJECT: {
    invoiceStatus: "REJECTED",
    requestStatus: "REJECTED",
    auditAction: "Human review completed",
    auditResult: "REJECTED",
    finalAction: "Final action blocked",
    finalResult: "PAYMENT_REJECTED",
  },
  REQUEST_CORRECTION: {
    invoiceStatus: "CORRECTION_REQUESTED",
    requestStatus: "CORRECTION_REQUESTED",
    auditAction: "Human review completed",
    auditResult: "CORRECTION_REQUESTED",
    finalAction: "Final action held",
    finalResult: "RETURNED_FOR_CORRECTION",
  },
  ESCALATE: {
    invoiceStatus: "ESCALATED",
    requestStatus: "ESCALATED",
    auditAction: "Human review completed",
    auditResult: "ESCALATED",
    finalAction: "Escalated to senior approver",
    finalResult: "ESCALATED_TO_ADMIN",
  },
};

export async function handleReviewerDecision(
  request: Request,
  invoiceId: string,
  decision: DecisionType
) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const invoice = await prisma.invoice.findUnique({
      where: { id: invoiceId },
    });

    if (!invoice) {
      return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
    }

    const policy = await prisma.policy.findUnique({
      where: { organizationId: invoice.organizationId },
    });

    let allowedRoles: UserRole[] = ["FINANCE_REVIEWER", "ADMIN"];
    if (policy?.approvalRolesJson) {
      try {
        const parsed = JSON.parse(policy.approvalRolesJson);
        if (Array.isArray(parsed) && parsed.length > 0) {
          allowedRoles = parsed as UserRole[];
        }
      } catch {
        // fallback to default allowed roles
      }
    }

    if (!canPerformReviewerAction(user.role, allowedRoles)) {
      return NextResponse.json(
        {
          error: `Role ${user.role} is not permitted to perform reviewer actions under active policy.`,
        },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsedBody = reviewerDecisionSchema.safeParse(body);
    if (!parsedBody.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsedBody.error.flatten() },
        { status: 400 }
      );
    }

    const comment = parsedBody.data.comment.trim();
    const cfg = DECISION_CONFIG[decision];

    let approvalRequest = await prisma.approvalRequest.findFirst({
      where: { invoiceId },
      orderBy: { createdAt: "desc" },
    });

    if (!approvalRequest) {
      approvalRequest = await prisma.approvalRequest.create({
        data: {
          invoiceId,
          requestedRole: "FINANCE_REVIEWER",
          status: cfg.requestStatus,
          reason: comment || "Manual reviewer action",
        },
      });
    } else {
      await prisma.approvalRequest.update({
        where: { id: approvalRequest.id },
        data: { status: cfg.requestStatus },
      });
    }

    const approval = await prisma.approval.create({
      data: {
        approvalRequestId: approvalRequest.id,
        invoiceId,
        reviewerId: user.id,
        decision,
        comment,
      },
      include: { reviewer: true },
    });

    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoiceId },
      data: {
        status: cfg.invoiceStatus,
        reviewedAt: new Date(),
      },
    });

    await logAuditEvent({
      invoiceId,
      actorType: "REVIEWER",
      actorName: `${user.name} (${user.role === "ADMIN" ? "Admin" : "Finance Reviewer"})`,
      action: cfg.auditAction,
      result: cfg.auditResult,
      evidenceReference: comment || invoice.invoiceNumber,
      details: { decision, comment, reviewerId: user.id },
    });

    await logAuditEvent({
      invoiceId,
      actorType: "SYSTEM",
      actorName: "ProofRun Payment Gate",
      action: cfg.finalAction,
      result: cfg.finalResult,
      evidenceReference: invoice.invoiceNumber,
    });

    await revertExternalDecisionOnReview({
      workflowType: "INVOICE_PAYMENT",
      entityId: invoice.id,
      newStatus: cfg.invoiceStatus,
      reviewerName: user.name,
      comment,
      appliedDetails: {
        invoiceNumber: invoice.invoiceNumber,
        vendorName: invoice.vendorNameRaw,
        totalAmount: invoice.totalAmount,
      },
    });

    return NextResponse.json({
      invoice: updatedInvoice,
      approval,
      message: `Invoice ${invoice.invoiceNumber} marked as ${cfg.invoiceStatus.replace(/_/g, " ")}.`,
    });
  } catch (err) {
    console.error("Reviewer decision error:", err);
    return NextResponse.json({ error: "Failed to record reviewer decision" }, { status: 500 });
  }
}
