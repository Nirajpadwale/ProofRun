import { prisma } from "@/lib/db";
import { extractTextFromBuffer } from "@/lib/pdf";
import { extractInvoiceWithAI } from "@/lib/services/ai-extractor";
import { buildClaimDrafts } from "@/lib/services/claim-generator";
import { validateInvoiceClaims } from "@/lib/services/validator";
import { calculateRiskAndRoute } from "@/lib/services/risk-scorer";
import { logAuditEvent } from "@/lib/services/audit";

export interface PipelineStepInfo {
  step: "UPLOAD" | "EXTRACT" | "VALIDATE" | "SCORE_RISK" | "ROUTE_DECISION";
  label: string;
  status: "COMPLETED";
  detail: string;
}

/**
 * Orchestrates the 5-stage Invoice Guard pipeline: extract -> validate -> score -> persist -> audit.
 */
export async function processUploadedInvoice(params: {
  buffer: Buffer;
  fileName: string;
  filePath: string;
  mimeType: string;
  organizationId?: string;
}) {
  const { buffer, fileName, filePath, mimeType, organizationId } = params;

  const org = organizationId
    ? await prisma.organization.findUnique({ where: { id: organizationId } })
    : await prisma.organization.findFirst();
  if (!org) {
    throw new Error("Organization not found. Please register a company account first.");
  }

  const policy =
    (await prisma.policy.findUnique({ where: { organizationId: org.id } })) ??
    (await prisma.policy.create({ data: { organizationId: org.id } }));

  // 1. Create initial Invoice + WorkflowRun in PROCESSING state
  const invoice = await prisma.invoice.create({
    data: {
      organizationId: org.id,
      invoiceNumber: "PENDING",
      invoiceDate: new Date().toISOString().slice(0, 10),
      dueDate: new Date().toISOString().slice(0, 10),
      subtotal: 0,
      taxAmount: 0,
      totalAmount: 0,
      currency: org.currency,
      description: "",
      bankAccountNumber: "",
      vendorGstNumber: "",
      vendorNameRaw: "",
      poNumberRaw: "",
      fileName,
      filePath,
      fileMimeType: mimeType,
      status: "PROCESSING",
      riskScore: 0,
      riskLevel: "LOW",
      isHistorical: false,
    },
  });

  const workflowRun = await prisma.workflowRun.create({
    data: {
      invoiceId: invoice.id,
      status: "RUNNING",
      currentStep: "UPLOAD",
      extractorMode: "MOCK",
    },
  });

  const steps: PipelineStepInfo[] = [];

  await logAuditEvent({
    invoiceId: invoice.id,
    actorType: "SYSTEM",
    actorName: "ProofRun Upload Gateway",
    action: "Invoice uploaded",
    result: "STORED",
    evidenceReference: fileName,
  });

  steps.push({
    step: "UPLOAD",
    label: "Upload",
    status: "COMPLETED",
    detail: `Stored ${fileName} (${Math.max(1, Math.round(buffer.length / 1024))} KB)`,
  });

  try {
    // 2. EXTRACT
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "EXTRACT" },
    });

    const parsedFile = await extractTextFromBuffer(buffer, mimeType, fileName);
    const extraction = await extractInvoiceWithAI(parsedFile, buffer, fileName);
    const extracted = extraction.data;

    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { extractorMode: extraction.extractorMode },
    });

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "AI",
      actorName:
        extraction.extractorMode === "MOCK"
          ? "ProofRun Mock AI Extractor"
          : `ProofRun ${extraction.extractorMode} Extractor`,
      action: "AI extraction completed",
      result: "EXTRACTED",
      evidenceReference: `${extracted.invoiceNumber} (${extraction.extractorMode})`,
    });

    // Build 14 ExtractedClaim records
    const claimDrafts = buildClaimDrafts(extracted);
    const claimMap = new Map<string, string>();
    for (const draft of claimDrafts) {
      const createdClaim = await prisma.extractedClaim.create({
        data: {
          invoiceId: invoice.id,
          workflowRunId: workflowRun.id,
          claimKey: draft.claimKey,
          claimName: draft.claimName,
          extractedValue: draft.extractedValue,
          confidence: draft.confidence,
        },
      });
      claimMap.set(draft.claimKey, createdClaim.id);
    }

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Claim Engine",
      action: "Claims generated",
      result: `${claimDrafts.length} CLAIMS`,
      evidenceReference: "14 standard invoice claims",
    });

    steps.push({
      step: "EXTRACT",
      label: "Extract",
      status: "COMPLETED",
      detail: `Extracted ${claimDrafts.length} claims via ${extraction.extractorMode}`,
    });

    // 3. VALIDATE
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "VALIDATE" },
    });

    const [vendors, purchaseOrders, existingInvoices] = await Promise.all([
      prisma.vendor.findMany({ where: { organizationId: org.id } }),
      prisma.purchaseOrder.findMany({ where: { organizationId: org.id } }),
      prisma.invoice.findMany({
        where: { organizationId: org.id, id: { not: invoice.id } },
        select: {
          id: true,
          invoiceNumber: true,
          uploadedAt: true,
          totalAmount: true,
          status: true,
        },
      }),
    ]);

    const validation = await validateInvoiceClaims({
      currentInvoiceId: invoice.id,
      data: extracted,
      vendors,
      purchaseOrders,
      existingInvoices,
      policy,
    });

    // Save EvidenceLinks
    for (const ev of validation.evidence) {
      await prisma.evidenceLink.create({
        data: {
          invoiceId: invoice.id,
          claimId: ev.claimKey ? (claimMap.get(ev.claimKey) ?? null) : null,
          sourceType: ev.sourceType,
          referenceId: ev.referenceId,
          referenceLabel: ev.referenceLabel,
          summary: ev.summary,
          rawDataJson: ev.rawDataJson,
        },
      });
    }

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Evidence Retriever",
      action: "Evidence retrieved",
      result: `${validation.evidence.length} SOURCES`,
      evidenceReference:
        [validation.matchedVendor?.name, validation.matchedPo?.poNumber]
          .filter(Boolean)
          .join(", ") || "Master Ledger",
    });

    // Save ValidationResults
    for (const res of validation.results) {
      await prisma.validationResult.create({
        data: {
          invoiceId: invoice.id,
          claimId: claimMap.get(res.claimKey) ?? null,
          ruleCode: res.ruleCode,
          ruleName: res.ruleName,
          claimName: res.claimName,
          extractedValue: res.extractedValue,
          status: res.status,
          severity: res.severity,
          evidenceSource: res.evidenceSource,
          explanation: res.explanation,
        },
      });
    }

    const failedCount = validation.results.filter((r) => r.status === "FAILED").length;
    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Rule Engine",
      action: "Rule checks executed",
      result: failedCount === 0 ? "ALL PASSED" : `${failedCount} FAILED`,
      evidenceReference: "10 deterministic policy rules",
    });

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "AI",
      actorName: "ProofRun Semantic Verifier",
      action: "AI verification completed",
      result: validation.aiVerification.uncertaintyFlag ? "FLAGGED" : "VERIFIED",
      evidenceReference: `Confidence ${Math.round(validation.aiVerification.confidence * 100)}%`,
    });

    steps.push({
      step: "VALIDATE",
      label: "Validate",
      status: "COMPLETED",
      detail: `${validation.results.length - failedCount}/10 rules passed, ${failedCount} failed`,
    });

    // 4. SCORE_RISK
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "SCORE_RISK" },
    });

    const risk = calculateRiskAndRoute({
      totalAmount: extracted.totalAmount,
      validation,
      policy,
    });

    await prisma.riskAssessment.create({
      data: {
        invoiceId: invoice.id,
        score: risk.score,
        level: risk.level,
        breakdownJson: JSON.stringify(risk.breakdown),
        routingDecision: risk.routingDecision,
        aiConfidence: validation.aiVerification.confidence,
        aiSummary: validation.aiVerification.explanation,
      },
    });

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Risk Scorer",
      action: "Risk score calculated",
      result: `${risk.score}/100 (${risk.level})`,
      evidenceReference: `${risk.breakdown.length} risk factor(s)`,
    });

    steps.push({
      step: "SCORE_RISK",
      label: "Score Risk",
      status: "COMPLETED",
      detail: `Score ${risk.score}/100 (${risk.level})`,
    });

    // 5. ROUTE_DECISION
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "ROUTE_DECISION" },
    });

    if (extracted.lineItems.length > 0) {
      await prisma.invoiceLineItem.createMany({
        data: extracted.lineItems.map((li) => ({
          invoiceId: invoice.id,
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          amount: li.amount,
        })),
      });
    }

    const updatedInvoice = await prisma.invoice.update({
      where: { id: invoice.id },
      data: {
        vendorId: validation.matchedVendor?.id ?? null,
        purchaseOrderId: validation.matchedPo?.id ?? null,
        invoiceNumber: extracted.invoiceNumber,
        invoiceDate: extracted.invoiceDate,
        dueDate: extracted.dueDate,
        subtotal: extracted.subtotal,
        taxAmount: extracted.taxAmount,
        totalAmount: extracted.totalAmount,
        currency: extracted.currency,
        description: extracted.invoiceDescription,
        bankAccountNumber: extracted.bankAccountNumber,
        vendorGstNumber: extracted.vendorGstNumber,
        vendorNameRaw: extracted.vendorName,
        poNumberRaw: extracted.poNumber,
        status: risk.invoiceStatus,
        riskScore: risk.score,
        riskLevel: risk.level,
        aiExplanation: validation.aiVerification.explanation,
        processedAt: new Date(),
      },
    });

    await prisma.approvalRequest.create({
      data: {
        invoiceId: invoice.id,
        requestedRole: "FINANCE_REVIEWER",
        status:
          risk.routingDecision === "AUTO_APPROVED"
            ? "AUTO_APPROVED"
            : risk.routingDecision === "BLOCKED"
              ? "BLOCKED"
              : "PENDING",
        reason: validation.aiVerification.explanation,
      },
    });

    await logAuditEvent({
      invoiceId: invoice.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Router",
      action: "Decision routed",
      result: risk.routingDecision,
      evidenceReference: `Policy threshold ₹${policy.maxAutoApprovalAmount.toLocaleString("en-IN")}`,
    });

    if (risk.routingDecision === "AUTO_APPROVED") {
      await logAuditEvent({
        invoiceId: invoice.id,
        actorType: "SYSTEM",
        actorName: "ProofRun Payment Gate",
        action: "Final action executed",
        result: "AUTO_APPROVED_FOR_PAYMENT",
        evidenceReference: extracted.poNumber || extracted.invoiceNumber,
      });
    } else if (risk.routingDecision === "BLOCKED") {
      await logAuditEvent({
        invoiceId: invoice.id,
        actorType: "SYSTEM",
        actorName: "ProofRun Payment Gate",
        action: "Final action blocked",
        result: "PAYMENT_BLOCKED",
        evidenceReference: validation.results
          .filter((r) => r.status === "FAILED")
          .map((r) => r.ruleCode)
          .join(", "),
      });
    }

    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: {
        status: "COMPLETED",
        currentStep: "COMPLETED",
        completedAt: new Date(),
      },
    });

    steps.push({
      step: "ROUTE_DECISION",
      label: "Route Decision",
      status: "COMPLETED",
      detail: `Routed as ${risk.routingDecision.replace(/_/g, " ")}`,
    });

    return {
      invoice: updatedInvoice,
      extracted,
      validationResults: validation.results,
      risk,
      extractorMode: extraction.extractorMode,
      steps,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Pipeline failed";
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: {
        status: "FAILED",
        currentStep: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    await prisma.invoice.update({
      where: { id: invoice.id },
      data: { status: "NEEDS_REVIEW", aiExplanation: `Processing error: ${message}` },
    });
    throw err;
  }
}
