import type { CrmPolicy } from "@prisma/client";
import { prisma } from "@/lib/db";
import { UserRole } from "@/lib/types";
import { retrieveCrmContext } from "@/lib/services/crm-context";
import { extractCrmUpdateProposal, generateCrmClaims } from "@/lib/services/crm-extractor";
import { validateCrmUpdateProposal } from "@/lib/services/crm-validator";
import { calculateCrmRiskAndRoute } from "@/lib/services/crm-risk-scorer";
import { applyCrmMutation } from "@/lib/services/crm-applier";
import { logCrmAuditEvent } from "@/lib/services/crm-audit";

export async function getOrCreateDefaultCrmPolicy(organizationId: string): Promise<CrmPolicy> {
  const existing = await prisma.crmPolicy.findUnique({
    where: { organizationId },
  });
  if (existing) return existing;
  return prisma.crmPolicy.create({ data: { organizationId } });
}

/**
 * Orchestrates the 7-stage CRM Update Guard pipeline: context -> extract -> validate -> score -> apply -> audit.
 */
export async function processCrmUpdatePipeline(params: {
  organizationId?: string;
  rawInputText: string;
  updateType?: string;
  accountHint?: string;
  contactHint?: string;
  dealIdHint?: string;
  actorRole: UserRole;
  submittedByName: string;
}) {
  const org = params.organizationId
    ? await prisma.organization.findUnique({ where: { id: params.organizationId } })
    : await prisma.organization.findFirst();

  if (!org) {
    throw new Error("No organization configured. Please register a company account first.");
  }

  const policy = await getOrCreateDefaultCrmPolicy(org.id);

  // 1. Initial CRM context lookup
  const initialContext = await retrieveCrmContext({
    organizationId: org.id,
    rawInputText: params.rawInputText,
    accountHint: params.accountHint,
    contactHint: params.contactHint,
    dealIdHint: params.dealIdHint,
  });

  // 2. AI / Rule extraction
  const extraction = await extractCrmUpdateProposal({
    rawInputText: params.rawInputText,
    updateTypeHint: params.updateType,
    accountHint: params.accountHint,
    contactHint: params.contactHint,
    dealIdHint: params.dealIdHint,
    context: initialContext,
  });

  // Re-retrieve refined context using extracted hints if initial hints were blank
  const context =
    !initialContext.deal && extraction.extracted.dealCode
      ? await retrieveCrmContext({
          organizationId: org.id,
          rawInputText: params.rawInputText,
          accountHint: extraction.extracted.accountName,
          contactHint: extraction.extracted.contactName,
          dealIdHint: extraction.extracted.dealCode,
          ownerHint: extraction.extracted.dealOwner,
          contactEmailHint: extraction.extracted.contactEmail,
          dealNameHint: extraction.extracted.dealName,
        })
      : await retrieveCrmContext({
          organizationId: org.id,
          rawInputText: params.rawInputText,
          accountHint: params.accountHint || extraction.extracted.accountName,
          contactHint: params.contactHint || extraction.extracted.contactName,
          dealIdHint: params.dealIdHint || extraction.extracted.dealCode,
          ownerHint: extraction.extracted.dealOwner,
          contactEmailHint: extraction.extracted.contactEmail,
          dealNameHint: extraction.extracted.dealName,
        });

  const beforeSnapshot = context.deal
    ? {
        dealCode: context.deal.dealCode,
        dealName: context.deal.dealName,
        accountName: context.deal.account.name,
        contactName: context.contact?.name ?? "None",
        stage: context.deal.stage,
        dealValue: context.deal.dealValue,
        expectedCloseDate: context.deal.expectedCloseDate,
        owner: context.deal.ownerEmployee?.name ?? "Unassigned",
        nextAction: context.deal.nextAction,
        hasSignedProposal: context.deal.hasSignedProposal,
        status: context.deal.status,
      }
    : {
        accountName: context.account?.name ?? "None",
        contactName: context.contact?.name ?? "None",
        status: "NEW_OR_UNLINKED",
      };

  // 3. Create initial CrmUpdateRequest + WorkflowRun
  const crmUpdate = await prisma.crmUpdateRequest.create({
    data: {
      organizationId: org.id,
      accountId: context.account?.id ?? null,
      contactId: context.contact?.id ?? null,
      dealId: context.deal?.id ?? null,
      updateType: extraction.extracted.updateType,
      rawInputText: params.rawInputText,
      submittedByRole: params.actorRole,
      accountNameRaw: extraction.extracted.accountName,
      contactNameRaw: extraction.extracted.contactName,
      contactEmailRaw: extraction.extracted.contactEmail,
      dealCodeRaw: extraction.extracted.dealCode,
      dealNameRaw: extraction.extracted.dealName,
      proposedDealValue: extraction.extracted.dealValue ?? context.deal?.dealValue ?? 0,
      proposedStage: extraction.extracted.dealStage || context.deal?.stage || "",
      proposedCloseDate: extraction.extracted.expectedCloseDate,
      isDeleteRequest: extraction.extracted.isDeleteRequest,
      isPrivacyConsentChange: extraction.extracted.isPrivacyConsentChange,
      evidenceProvided: extraction.extracted.evidenceSummary,
      proposedDataJson: JSON.stringify(extraction.extracted),
      beforeSnapshotJson: JSON.stringify(beforeSnapshot),
      status: "PROCESSING",
    },
  });

  const workflowRun = await prisma.workflowRun.create({
    data: {
      workflowType: "CRM_UPDATE",
      crmUpdateRequestId: crmUpdate.id,
      status: "PROCESSING",
      currentStep: "EXTRACT",
      extractorMode: extraction.mode,
    },
  });

  await logCrmAuditEvent({
    crmUpdateRequestId: crmUpdate.id,
    actorType: "SYSTEM",
    actorName: params.submittedByName,
    action: "CRM update requested",
    result: "RECORDED",
    evidenceReference: `${extraction.extracted.updateType}${
      context.deal ? ` (${context.deal.dealCode})` : ""
    }`,
  });

  await logCrmAuditEvent({
    crmUpdateRequestId: crmUpdate.id,
    actorType: "AI",
    actorName: `ProofRun CRM Extractor (${extraction.mode})`,
    action: "Input analyzed and CRM context retrieved",
    result: "EXTRACTED",
    evidenceReference: context.deal
      ? `${context.deal.dealCode} | ${context.account?.name}`
      : extraction.extracted.accountName,
  });

  // 4. Claims & Evidences
  const claimItems = generateCrmClaims(extraction.extracted, context);
  const createdClaims: Array<{ id: string; claimKey: string }> = [];
  for (const c of claimItems) {
    const created = await prisma.crmUpdateClaim.create({
      data: {
        crmUpdateRequestId: crmUpdate.id,
        workflowRunId: workflowRun.id,
        claimKey: c.claimKey,
        claimName: c.claimName,
        currentValue: c.currentValue,
        proposedValue: c.proposedValue,
        confidence: c.confidence,
      },
    });
    createdClaims.push({ id: created.id, claimKey: created.claimKey });
  }
  const claimIdByKey = new Map(createdClaims.map((c) => [c.claimKey, c.id]));

  await logCrmAuditEvent({
    crmUpdateRequestId: crmUpdate.id,
    actorType: "AI",
    actorName: "ProofRun Claim Generator",
    action: "Claims generated",
    result: `${claimItems.length}_CLAIMS`,
    evidenceReference: "16 independently checkable CRM claims",
  });

  const evidencePayload: Array<{
    crmUpdateRequestId: string;
    claimId?: string;
    sourceType: string;
    referenceId: string;
    referenceLabel: string;
    summary: string;
    rawDataJson: string;
  }> = [];

  if (context.account) {
    evidencePayload.push({
      crmUpdateRequestId: crmUpdate.id,
      claimId: claimIdByKey.get("account_name"),
      sourceType: "CRM_ACCOUNT",
      referenceId: context.account.id,
      referenceLabel: `CRM Account (${context.account.accountCode})`,
      summary: `${context.account.name} · ${context.account.industry} · ${context.account.status}`,
      rawDataJson: JSON.stringify(context.account),
    });
  }
  if (context.contact) {
    evidencePayload.push({
      crmUpdateRequestId: crmUpdate.id,
      claimId: claimIdByKey.get("contact_name"),
      sourceType: "CRM_CONTACT",
      referenceId: context.contact.id,
      referenceLabel: `CRM Contact (${context.contact.name})`,
      summary: `${context.contact.name} <${context.contact.email}> · ${context.contact.title}`,
      rawDataJson: JSON.stringify(context.contact),
    });
  }
  if (context.deal) {
    evidencePayload.push({
      crmUpdateRequestId: crmUpdate.id,
      claimId: claimIdByKey.get("deal_value"),
      sourceType: "CRM_DEAL",
      referenceId: context.deal.id,
      referenceLabel: `CRM Deal (${context.deal.dealCode})`,
      summary: `Stage=${context.deal.stage}, Value=₹${context.deal.dealValue.toLocaleString(
        "en-IN"
      )}, Close=${context.deal.expectedCloseDate}, SignedProposal=${
        context.deal.hasSignedProposal
      }`,
      rawDataJson: JSON.stringify(context.deal),
    });
  }
  if (context.proposedOwner) {
    evidencePayload.push({
      crmUpdateRequestId: crmUpdate.id,
      claimId: claimIdByKey.get("deal_owner"),
      sourceType: "CRM_EMPLOYEE",
      referenceId: context.proposedOwner.id,
      referenceLabel: `CRM Employee (${context.proposedOwner.employeeCode})`,
      summary: `${context.proposedOwner.name} · ${context.proposedOwner.roleTitle} · ${context.proposedOwner.status}`,
      rawDataJson: JSON.stringify(context.proposedOwner),
    });
  }
  evidencePayload.push({
    crmUpdateRequestId: crmUpdate.id,
    claimId: claimIdByKey.get("evidence_source"),
    sourceType: "CRM_POLICY",
    referenceId: policy.id,
    referenceLabel: "CRM Guard Policy",
    summary: `Manager limit ₹${policy.managerApprovalDealValue.toLocaleString(
      "en-IN"
    )}, Max variance ${policy.maxDealValueChangePercent}%, Won requires signed proposal`,
    rawDataJson: JSON.stringify(policy),
  });

  await prisma.crmUpdateEvidence.createMany({ data: evidencePayload });

  // 5. Validation (14 deterministic rules + AI verification)
  const validation = await validateCrmUpdateProposal({
    rawInputText: params.rawInputText,
    extracted: extraction.extracted,
    context,
    policy,
    actorRole: params.actorRole,
  });

  await prisma.crmUpdateValidationResult.createMany({
    data: validation.results.map((r) => ({
      crmUpdateRequestId: crmUpdate.id,
      claimId: claimIdByKey.get(r.claimKey) ?? null,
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

  await logCrmAuditEvent({
    crmUpdateRequestId: crmUpdate.id,
    actorType: "SYSTEM",
    actorName: "ProofRun CRM Validator",
    action: "Duplicate check and 14 policy checks executed",
    result: validation.hasBlockedViolation
      ? "VIOLATIONS_FOUND"
      : validation.hasValueChangeAboveThreshold || validation.hasDuplicateRisk
        ? "REVIEW_REQUIRED"
        : "ALL_PASSED",
    evidenceReference: `${
      validation.results.filter((r) => r.status === "PASSED").length
    }/14 passed`,
    details: { issuesFound: validation.issuesFound },
  });

  // 6. Risk Scoring & Routing
  const risk = calculateCrmRiskAndRoute(validation);

  await prisma.crmUpdateRiskAssessment.create({
    data: {
      crmUpdateRequestId: crmUpdate.id,
      score: risk.score,
      level: risk.level,
      breakdownJson: JSON.stringify(risk.breakdown),
      routingDecision: risk.routingDecision,
      aiConfidence: validation.confidence,
      aiSummary: risk.summary,
    },
  });

  await logCrmAuditEvent({
    crmUpdateRequestId: crmUpdate.id,
    actorType: "SYSTEM",
    actorName: "ProofRun CRM Risk Scorer",
    action: "Risk score calculated and decision routed",
    result: risk.routingDecision,
    evidenceReference: `Risk Score ${risk.score}/100 (${risk.level})`,
  });

  // 7. Apply mutation ONLY if auto-approved (APPLIED)
  const now = new Date();
  let appliedSummary = "";
  let afterSnapshot: Record<string, unknown> = beforeSnapshot;

  if (risk.routingDecision === "APPLIED") {
    const mutation = await applyCrmMutation({
      organizationId: org.id,
      extracted: extraction.extracted,
      context,
    });
    appliedSummary = mutation.appliedSummary;
    afterSnapshot = mutation.afterSnapshot;

    await logCrmAuditEvent({
      crmUpdateRequestId: crmUpdate.id,
      actorType: "SYSTEM",
      actorName: "ProofRun CRM Applier",
      action: "CRM record updated automatically",
      result: "APPLIED",
      evidenceReference: appliedSummary,
    });
  } else {
    appliedSummary =
      risk.routingDecision === "BLOCKED"
        ? "Blocked: Live CRM records were NOT modified."
        : "Pending human review: Live CRM records were NOT modified yet.";
  }

  await prisma.crmUpdateRequest.update({
    where: { id: crmUpdate.id },
    data: {
      status: risk.routingDecision,
      riskScore: risk.score,
      riskLevel: risk.level,
      aiExplanation: validation.aiExplanation,
      issuesFoundJson: JSON.stringify(validation.issuesFound),
      suggestedCorrectionJson: JSON.stringify({
        suggestion: validation.suggestedCorrectedUpdate,
      }),
      afterSnapshotJson: JSON.stringify(afterSnapshot),
      appliedChangesSummary: appliedSummary,
      affectsForecasting: validation.affectsForecasting,
      processedAt: now,
      appliedAt: risk.routingDecision === "APPLIED" ? now : null,
    },
  });

  await prisma.workflowRun.update({
    where: { id: workflowRun.id },
    data: {
      status: risk.routingDecision,
      currentStep: "COMPLETED",
      completedAt: now,
    },
  });

  return prisma.crmUpdateRequest.findUnique({
    where: { id: crmUpdate.id },
    include: {
      account: true,
      contact: true,
      deal: true,
      claims: true,
      evidences: true,
      validationResults: true,
      riskAssessment: true,
      approvals: { include: { reviewer: true } },
      auditEvents: { orderBy: { createdAt: "asc" } },
    },
  });
}
