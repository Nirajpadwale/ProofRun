import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { extractTextFromBuffer } from "@/lib/pdf";
import { extractRefundWithAI } from "@/lib/services/refund-extractor";
import { buildRefundClaimDrafts } from "@/lib/services/refund-claim-generator";
import { validateRefundClaims } from "@/lib/services/refund-validator";
import { calculateRefundRiskAndRoute } from "@/lib/services/refund-risk-scorer";
import { logRefundAuditEvent } from "@/lib/services/refund-audit";

/**
 * Orchestrates the 6-stage Refund Guard pipeline: extract -> validate -> score -> persist -> audit.
 */
export async function processRefundRequest(params: {
  customerMessage: string;
  customerNameOverride?: string;
  customerEmailOverride?: string;
  orderIdOverride?: string;
  requestedAmountOverride?: number;
  deliveryDateOverride?: string;
  proofFileName?: string;
  proofFilePath?: string;
  proofMimeType?: string;
  organizationId?: string;
}) {
  const {
    customerMessage,
    customerNameOverride,
    customerEmailOverride,
    orderIdOverride,
    requestedAmountOverride,
    deliveryDateOverride,
    proofFileName = "",
    proofFilePath = "",
    proofMimeType = "",
    organizationId,
  } = params;

  const org = organizationId
    ? await prisma.organization.findUnique({ where: { id: organizationId } })
    : await prisma.organization.findFirst();
  if (!org) {
    throw new Error("Organization not found. Please register a company account first.");
  }

  const policy =
    (await prisma.refundPolicy.findUnique({ where: { organizationId: org.id } })) ??
    (await prisma.refundPolicy.create({ data: { organizationId: org.id } }));

  // 1. Create initial RefundRequest + WorkflowRun (workflowType: CUSTOMER_REFUND)
  const refundRequest = await prisma.refundRequest.create({
    data: {
      organizationId: org.id,
      orderNumberRaw: orderIdOverride?.trim().toUpperCase() || "PENDING",
      customerNameRaw: "Analyzing...",
      customerEmailRaw: "",
      productNameRaw: "",
      purchaseDateRaw: "",
      deliveryDateRaw: "",
      refundReasonRaw: "",
      requestedAmount: 0,
      currency: org.currency,
      refundMethodRaw: "",
      customerSentiment: "Neutral",
      evidenceMentioned: proofFileName ? `Attached (${proofFileName})` : "",
      originalMessage: customerMessage,
      proofFileName,
      proofFilePath,
      proofMimeType,
      status: "PROCESSING",
      riskScore: 0,
      riskLevel: "LOW",
      isHistorical: false,
    },
  });

  const workflowRun = await prisma.workflowRun.create({
    data: {
      workflowType: "CUSTOMER_REFUND",
      refundRequestId: refundRequest.id,
      status: "RUNNING",
      currentStep: "REQUEST_RECEIVED",
      extractorMode: "MOCK",
    },
  });

  await logRefundAuditEvent({
    refundRequestId: refundRequest.id,
    actorType: "SYSTEM",
    actorName: "ProofRun Refund Intake",
    action: "Refund request received",
    result: "RECORDED",
    evidenceReference: orderIdOverride || proofFileName || "Customer message",
  });

  try {
    // 2. AI ANALYSIS
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "AI_ANALYSIS" },
    });

    let proofDocumentText = "";
    if (proofFilePath && proofMimeType === "application/pdf") {
      try {
        const absPath = path.join(process.cwd(), proofFilePath);
        if (fs.existsSync(absPath)) {
          const parsedPdf = await extractTextFromBuffer(
            fs.readFileSync(absPath),
            proofMimeType,
            proofFileName
          );
          proofDocumentText = parsedPdf.text;
        }
      } catch {
        // ignore proof PDF extraction fallback
      }
    }

    const extraction = await extractRefundWithAI({
      customerMessage,
      customerNameOverride,
      customerEmailOverride,
      orderIdOverride,
      requestedAmountOverride,
      deliveryDateOverride,
      proofFileName,
      proofDocumentText,
    });
    const extracted = extraction.data;

    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { extractorMode: extraction.extractorMode },
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "AI",
      actorName:
        extraction.extractorMode === "MOCK"
          ? "ProofRun Mock Refund Analyzer"
          : `ProofRun ${extraction.extractorMode} Refund Analyzer`,
      action: "Customer message analyzed",
      result: "EXTRACTED",
      evidenceReference: `${extracted.orderId || "No Order ID"} (${extraction.extractorMode})`,
    });

    // Generate RefundClaims
    const claimDrafts = buildRefundClaimDrafts(extracted);
    const claimMap = new Map<string, string>();
    for (const draft of claimDrafts) {
      const created = await prisma.refundClaim.create({
        data: {
          refundRequestId: refundRequest.id,
          workflowRunId: workflowRun.id,
          claimKey: draft.claimKey,
          claimName: draft.claimName,
          extractedValue: draft.extractedValue,
          confidence: draft.confidence,
        },
      });
      claimMap.set(draft.claimKey, created.id);
    }

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Claim Engine",
      action: "Claims generated",
      result: `${claimDrafts.length} CLAIMS`,
      evidenceReference: "11 refund verification claims",
    });

    // 3. POLICY CHECK & DUPLICATE CHECK
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "POLICY_CHECK" },
    });

    const [orders, customers, existingRefunds] = await Promise.all([
      prisma.order.findMany({
        where: { organizationId: org.id },
        include: { customer: true },
      }),
      prisma.customer.findMany({ where: { organizationId: org.id } }),
      prisma.refundRequest.findMany({
        where: { organizationId: org.id, id: { not: refundRequest.id } },
        select: {
          id: true,
          orderNumberRaw: true,
          customerId: true,
          requestedAmount: true,
          status: true,
          refundReasonRaw: true,
          createdAt: true,
        },
      }),
    ]);

    const validation = await validateRefundClaims({
      currentRefundId: refundRequest.id,
      data: extracted,
      originalMessage: customerMessage,
      proofFileName,
      orders,
      customers,
      existingRefunds,
      policy,
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Order & History Retriever",
      action: "Order and refund history retrieved",
      result: validation.matchedOrder ? "ORDER_MATCHED" : "ORDER_NOT_FOUND",
      evidenceReference: validation.matchedOrder?.orderNumber ?? (extracted.orderId || "None"),
    });

    for (const ev of validation.evidence) {
      await prisma.refundEvidence.create({
        data: {
          refundRequestId: refundRequest.id,
          claimId: ev.claimKey ? (claimMap.get(ev.claimKey) ?? null) : null,
          sourceType: ev.sourceType,
          referenceId: ev.referenceId,
          referenceLabel: ev.referenceLabel,
          summary: ev.summary,
          rawDataJson: ev.rawDataJson,
        },
      });
    }

    for (const res of validation.results) {
      await prisma.refundValidationResult.create({
        data: {
          refundRequestId: refundRequest.id,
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
    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Refund Policy Engine",
      action: "Policy checks executed",
      result: failedCount === 0 ? "ALL PASSED" : `${failedCount} FAILED`,
      evidenceReference: "10 deterministic refund policy rules",
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Duplicate Guard",
      action: "Duplicate refund check completed",
      result: validation.flags.duplicateDetected ? "DUPLICATE_FOUND" : "CLEAR",
      evidenceReference: extracted.orderId || "Order ledger",
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "AI",
      actorName: "ProofRun Semantic Verifier",
      action: "AI verification completed",
      result: validation.aiVerification.suspiciousOrFraudulent ? "FLAGGED" : "VERIFIED",
      evidenceReference: `Confidence ${Math.round(validation.aiVerification.confidence * 100)}%`,
    });

    // 4. RISK SCORE
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: { currentStep: "RISK_SCORE" },
    });

    const risk = calculateRefundRiskAndRoute({
      requestedAmount: extracted.requestedAmount,
      validation,
      policy,
    });

    await prisma.refundRiskAssessment.create({
      data: {
        refundRequestId: refundRequest.id,
        score: risk.score,
        level: risk.level,
        breakdownJson: JSON.stringify(risk.breakdown),
        routingDecision: risk.routingDecision,
        aiConfidence: validation.aiVerification.confidence,
        aiSummary: validation.aiVerification.explanation,
      },
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Risk Scorer",
      action: "Risk score calculated",
      result: `${risk.score}/100 (${risk.level})`,
      evidenceReference: `${risk.breakdown.length} risk factor(s)`,
    });

    // 5. ROUTE DECISION
    const updatedRefund = await prisma.refundRequest.update({
      where: { id: refundRequest.id },
      data: {
        customerId: validation.matchedCustomer?.id ?? null,
        orderId: validation.matchedOrder?.id ?? null,
        orderNumberRaw: extracted.orderId || validation.matchedOrder?.orderNumber || "MISSING",
        customerNameRaw: validation.matchedCustomer?.name ?? extracted.customerName,
        customerEmailRaw: validation.matchedCustomer?.email ?? extracted.customerEmail,
        productNameRaw: validation.matchedOrder?.productName ?? extracted.productName,
        productCategoryRaw:
          validation.matchedOrder?.productCategory ?? extracted.productCategory,
        purchaseDateRaw: validation.matchedOrder?.purchaseDate ?? extracted.purchaseDate,
        deliveryDateRaw: validation.matchedOrder?.deliveryDate ?? extracted.deliveryDate,
        refundReasonRaw: extracted.refundReason,
        requestedAmount: extracted.requestedAmount,
        currency: extracted.currency,
        refundMethodRaw:
          extracted.refundMethod === "Original Payment Method" && validation.matchedOrder
            ? validation.matchedOrder.paymentMethod
            : extracted.refundMethod,
        customerSentiment: extracted.customerSentiment,
        evidenceMentioned: extracted.evidenceMentioned,
        status: risk.refundStatus,
        riskScore: risk.score,
        riskLevel: risk.level,
        aiExplanation: validation.aiVerification.explanation,
        recommendedAction: validation.aiVerification.recommendedAction,
        processedAt: new Date(),
      },
    });

    await logRefundAuditEvent({
      refundRequestId: refundRequest.id,
      actorType: "SYSTEM",
      actorName: "ProofRun Refund Router",
      action: "Decision routed",
      result: risk.routingDecision,
      evidenceReference: `Auto-approve limit ₹${policy.maxAutoApproveAmount.toLocaleString("en-IN")}`,
    });

    if (risk.routingDecision === "AUTO_APPROVED") {
      await logRefundAuditEvent({
        refundRequestId: refundRequest.id,
        actorType: "SYSTEM",
        actorName: "ProofRun Refund Disbursement Gate",
        action: "Final refund decision recorded",
        result: "AUTO_APPROVED",
        evidenceReference: updatedRefund.orderNumberRaw,
      });
    } else if (risk.routingDecision === "BLOCKED") {
      await logRefundAuditEvent({
        refundRequestId: refundRequest.id,
        actorType: "SYSTEM",
        actorName: "ProofRun Refund Disbursement Gate",
        action: "Final refund decision recorded",
        result: "REFUND_BLOCKED",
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

    return {
      refundRequest: updatedRefund,
      extracted,
      validationResults: validation.results,
      risk,
      extractorMode: extraction.extractorMode,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Refund pipeline failed";
    await prisma.workflowRun.update({
      where: { id: workflowRun.id },
      data: {
        status: "FAILED",
        currentStep: "FAILED",
        errorMessage: message,
        completedAt: new Date(),
      },
    });
    await prisma.refundRequest.update({
      where: { id: refundRequest.id },
      data: {
        status: "NEEDS_REVIEW",
        aiExplanation: `Processing error: ${message}`,
      },
    });
    throw err;
  }
}
