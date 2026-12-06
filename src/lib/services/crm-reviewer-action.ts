import { prisma } from "@/lib/db";
import { canReviewCrmUpdateAction } from "@/lib/auth";
import { ExtractedCrmUpdateData, UserRole } from "@/lib/types";
import { getOrCreateDefaultCrmPolicy } from "@/lib/services/crm-pipeline";
import { retrieveCrmContext } from "@/lib/services/crm-context";
import { validateCrmUpdateProposal } from "@/lib/services/crm-validator";
import { calculateCrmRiskAndRoute } from "@/lib/services/crm-risk-scorer";
import { applyCrmMutation } from "@/lib/services/crm-applier";
import { logCrmAuditEvent } from "@/lib/services/crm-audit";
import { revertExternalDecisionOnReview } from "@/lib/services/saas-gateway";

export type CrmReviewerDecision =
  | "APPROVE"
  | "EDIT_APPLY"
  | "REJECT"
  | "REQUEST_REVISION"
  | "ESCALATE";

export async function executeCrmReviewerAction(params: {
  crmUpdateRequestId: string;
  reviewerId: string;
  reviewerName: string;
  reviewerRole: UserRole;
  decision: CrmReviewerDecision;
  edits?: {
    dealStage?: string;
    dealValue?: number;
    expectedCloseDate?: string;
    dealOwner?: string;
    nextAction?: string;
    notes?: string;
    lossReason?: string;
  };
  comment?: string;
}) {
  const existing = await prisma.crmUpdateRequest.findUnique({
    where: { id: params.crmUpdateRequestId },
    include: {
      account: true,
      contact: true,
      deal: { include: { account: true, ownerEmployee: true } },
      validationResults: true,
    },
  });

  if (!existing) {
    return {
      ok: false as const,
      status: 404,
      error: "CRM update request not found.",
    };
  }

  let extracted: ExtractedCrmUpdateData;
  try {
    extracted = JSON.parse(existing.proposedDataJson) as ExtractedCrmUpdateData;
  } catch {
    extracted = {
      updateType: existing.updateType,
      secondaryAction: "",
      accountName: existing.accountNameRaw,
      contactName: existing.contactNameRaw,
      contactEmail: existing.contactEmailRaw,
      contactPhone: "",
      dealCode: existing.dealCodeRaw,
      dealName: existing.dealNameRaw,
      dealValue: existing.proposedDealValue,
      dealStage: existing.proposedStage,
      expectedCloseDate: existing.proposedCloseDate,
      dealOwner: existing.deal?.ownerEmployee?.name ?? "",
      leadSource: "Inbound",
      nextAction: "",
      notes: existing.rawInputText,
      productOrService: existing.deal?.productService ?? "",
      decisionMakers: existing.contactNameRaw,
      risksOrBlockers: "",
      lossReason: "",
      evidenceSummary: existing.evidenceProvided,
      hasSupportingEvidence: false,
      isDeleteRequest: existing.isDeleteRequest,
      isPrivacyConsentChange: existing.isPrivacyConsentChange,
    };
  }

  const policy = await getOrCreateDefaultCrmPolicy(existing.organizationId);
  const currentDealVal = existing.deal?.dealValue ?? 0;
  const candidateDealVal =
    params.edits?.dealValue !== undefined
      ? params.edits.dealValue
      : extracted.dealValue ?? currentDealVal;
  const percentChange =
    currentDealVal > 0
      ? (Math.abs(candidateDealVal - currentDealVal) / currentDealVal) * 100
      : 0;

  const isWonOrHighRisk =
    extracted.updateType === "Mark deal as won" ||
    (params.edits?.dealStage || extracted.dealStage) === "Won" ||
    existing.riskLevel === "CRITICAL" ||
    existing.riskLevel === "HIGH";

  const roleCheck = canReviewCrmUpdateAction({
    role: params.reviewerRole,
    decision: params.decision,
    dealValue: candidateDealVal,
    percentChange,
    maxChangePercent: policy.maxDealValueChangePercent,
    managerLimit: policy.managerApprovalDealValue,
    directorLimit: policy.directorApprovalDealValue,
    isWonOrHighRisk,
  });

  if (!roleCheck.allowed) {
    return {
      ok: false as const,
      status: 403,
      error: roleCheck.reason || "Unauthorized role for this CRM action.",
    };
  }

  // Delete requests are never allowed to be applied even by reviewers
  if (
    (params.decision === "APPROVE" || params.decision === "EDIT_APPLY") &&
    existing.isDeleteRequest &&
    policy.blockAiDelete
  ) {
    return {
      ok: false as const,
      status: 422,
      error:
        "AI record delete requests are permanently blocked by ProofRun Delete Protection policy. Reject this request instead.",
    };
  }

  const now = new Date();
  const nextStatus =
    params.decision === "APPROVE" || params.decision === "EDIT_APPLY"
      ? "APPLIED"
      : params.decision === "REJECT"
      ? "REJECTED"
      : params.decision === "REQUEST_REVISION"
      ? "REVISION_REQUESTED"
      : "ESCALATED";

  let appliedChangesSummary = existing.appliedChangesSummary;
  let afterSnapshotJson = existing.afterSnapshotJson;
  let updatedAccountId = existing.accountId;
  let updatedContactId = existing.contactId;
  let updatedDealId = existing.dealId;

  if (params.decision === "APPROVE" || params.decision === "EDIT_APPLY") {
    const context = await retrieveCrmContext({
      organizationId: existing.organizationId,
      rawInputText: existing.rawInputText,
      accountHint: existing.accountNameRaw,
      contactHint: existing.contactNameRaw,
      dealIdHint: existing.dealCodeRaw || existing.deal?.dealCode,
      ownerHint: params.edits?.dealOwner || extracted.dealOwner,
      contactEmailHint: existing.contactEmailRaw,
      dealNameHint: existing.dealNameRaw,
    });

    const editedExtracted: ExtractedCrmUpdateData = {
      ...extracted,
      dealStage: params.edits?.dealStage || extracted.dealStage,
      dealValue:
        params.edits?.dealValue !== undefined
          ? params.edits.dealValue
          : extracted.dealValue,
      expectedCloseDate:
        params.edits?.expectedCloseDate || extracted.expectedCloseDate,
      dealOwner: params.edits?.dealOwner || extracted.dealOwner,
      nextAction: params.edits?.nextAction || extracted.nextAction,
      notes: params.edits?.notes || extracted.notes,
      lossReason: params.edits?.lossReason || extracted.lossReason,
      // When editing, avoid creating a duplicate contact if one already exists
      secondaryAction:
        params.decision === "EDIT_APPLY" ? "" : extracted.secondaryAction,
    };

    if (params.decision === "EDIT_APPLY") {
      const recheck = await validateCrmUpdateProposal({
        rawInputText: existing.rawInputText,
        extracted: editedExtracted,
        context,
        policy,
        actorRole: params.reviewerRole,
        isHumanApprovedOverride: true,
      });

      if (recheck.hasBlockedViolation) {
        return {
          ok: false as const,
          status: 422,
          error: `Edited update still triggers critical block: ${recheck.issuesFound.join(
            "; "
          )}`,
        };
      }

      const recheckRisk = calculateCrmRiskAndRoute(recheck);
      await prisma.crmUpdateValidationResult.deleteMany({
        where: { crmUpdateRequestId: existing.id },
      });
      await prisma.crmUpdateValidationResult.createMany({
        data: recheck.results.map((r) => ({
          crmUpdateRequestId: existing.id,
          ruleCode: r.ruleCode,
          ruleName: r.ruleName,
          claimName: r.claimName,
          currentValue: r.currentValue,
          proposedValue: r.proposedValue,
          status: r.status,
          severity: r.severity,
          evidenceSource: r.evidenceSource,
          explanation: r.explanation,
        })),
      });

      await prisma.crmUpdateRiskAssessment.upsert({
        where: { crmUpdateRequestId: existing.id },
        update: {
          score: recheckRisk.score,
          level: recheckRisk.level,
          breakdownJson: JSON.stringify(recheckRisk.breakdown),
          routingDecision: "APPLIED",
          aiSummary: `Edited and approved by ${params.reviewerName} (${params.reviewerRole}).`,
        },
        create: {
          crmUpdateRequestId: existing.id,
          score: recheckRisk.score,
          level: recheckRisk.level,
          breakdownJson: JSON.stringify(recheckRisk.breakdown),
          routingDecision: "APPLIED",
          aiConfidence: recheck.confidence,
          aiSummary: `Edited and approved by ${params.reviewerName} (${params.reviewerRole}).`,
        },
      });
    }

    const mutation = await applyCrmMutation({
      organizationId: existing.organizationId,
      extracted: editedExtracted,
      context,
      overrides: params.edits,
    });
    appliedChangesSummary = mutation.appliedSummary;
    afterSnapshotJson = JSON.stringify(mutation.afterSnapshot);
    updatedAccountId = mutation.accountId;
    updatedContactId = mutation.contactId;
    updatedDealId = mutation.dealId;
  }

  await prisma.crmUpdateApproval.create({
    data: {
      crmUpdateRequestId: existing.id,
      reviewerId: params.reviewerId,
      decision: params.decision,
      editedPayloadJson: JSON.stringify(params.edits ?? {}),
      comment: params.comment ?? "",
    },
  });

  await prisma.crmUpdateRequest.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      accountId: updatedAccountId,
      contactId: updatedContactId,
      dealId: updatedDealId,
      proposedDealValue:
        params.edits?.dealValue !== undefined
          ? params.edits.dealValue
          : existing.proposedDealValue,
      proposedStage: params.edits?.dealStage || existing.proposedStage,
      proposedCloseDate:
        params.edits?.expectedCloseDate || existing.proposedCloseDate,
      appliedChangesSummary,
      afterSnapshotJson,
      reviewedAt: now,
      appliedAt: nextStatus === "APPLIED" ? now : existing.appliedAt,
    },
  });

  await prisma.workflowRun.updateMany({
    where: { crmUpdateRequestId: existing.id },
    data: { status: nextStatus, completedAt: now },
  });

  const actionLabel =
    params.decision === "APPROVE"
      ? "Human review completed — Approved and CRM record updated"
      : params.decision === "EDIT_APPLY"
      ? "Human review completed — Edited and CRM record updated"
      : params.decision === "REJECT"
      ? "Human review completed — CRM update rejected"
      : params.decision === "REQUEST_REVISION"
      ? "Human review completed — Revision requested"
      : "Human review completed — CRM update escalated";

  await logCrmAuditEvent({
    crmUpdateRequestId: existing.id,
    actorType: "REVIEWER",
    actorName: `${params.reviewerName} (${params.reviewerRole})`,
    action: actionLabel,
    result: nextStatus,
    evidenceReference:
      nextStatus === "APPLIED"
        ? appliedChangesSummary
        : params.comment || existing.dealCodeRaw || existing.accountNameRaw,
    details: {
      decision: params.decision,
      comment: params.comment ?? "",
    },
  });

  await revertExternalDecisionOnReview({
    workflowType: "CRM_UPDATE",
    entityId: existing.id,
    newStatus: nextStatus,
    reviewerName: params.reviewerName,
    comment: params.comment,
    appliedDetails: {
      dealCode: existing.dealCodeRaw,
      appliedChangesSummary,
    },
  });

  const updated = await prisma.crmUpdateRequest.findUnique({
    where: { id: existing.id },
    include: {
      account: true,
      contact: true,
      deal: { include: { ownerEmployee: true, account: true } },
      claims: true,
      evidences: true,
      validationResults: true,
      riskAssessment: true,
      approvals: { include: { reviewer: true }, orderBy: { createdAt: "desc" } },
      auditEvents: { orderBy: { createdAt: "asc" } },
    },
  });

  return { ok: true as const, status: 200, crmUpdate: updated };
}
