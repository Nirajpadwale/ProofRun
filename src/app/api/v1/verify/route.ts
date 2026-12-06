import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { buildSimplePdfBuffer } from "@/lib/pdf-builder";
import { externalVerifySchema } from "@/lib/schemas";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { processUploadedInvoice } from "@/lib/services/pipeline";
import { processRefundRequest } from "@/lib/services/refund-pipeline";
import { processCustomerReplyPipeline } from "@/lib/services/reply-pipeline";
import { processCrmUpdatePipeline } from "@/lib/services/crm-pipeline";
import {
  authenticateApiKey,
  recordExternalRequestAndDispatch,
  recordUsageCharge,
} from "@/lib/services/saas-gateway";
import { WorkflowType } from "@/lib/types";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rl = checkRateLimit(`v1:verify:${ip}`, 120, 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Retry shortly." },
        {
          status: 429,
          headers: { ...CORS_HEADERS, "Retry-After": String(rl.retryAfterSec) },
        }
      );
    }
    const rawKey =
      request.headers.get("x-api-key") || request.headers.get("authorization");
    const contentType = request.headers.get("content-type") || "";

    let moduleKey: WorkflowType = "INVOICE_PAYMENT";
    let externalRefId = "";
    let callbackUrl = "";
    let sourceSiteUrl = "";
    let payload: Record<string, unknown> = {};
    let uploadedFile: File | null = null;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      moduleKey = (String(formData.get("module") || "INVOICE_PAYMENT") as WorkflowType);
      externalRefId = String(formData.get("externalRefId") || "");
      callbackUrl = String(formData.get("callbackUrl") || "");
      sourceSiteUrl = String(formData.get("sourceSiteUrl") || "");
      const payloadRaw = String(formData.get("payload") || "{}");
      try {
        payload = JSON.parse(payloadRaw);
      } catch {
        payload = {};
      }
      const f = formData.get("file");
      if (f instanceof File && f.size > 0) uploadedFile = f;
    } else {
      const json = await request.json().catch(() => null);
      const parsed = externalVerifySchema.safeParse(json);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid v1 verify payload" },
          { status: 400, headers: CORS_HEADERS }
        );
      }
      moduleKey = parsed.data.module;
      externalRefId = parsed.data.externalRefId;
      callbackUrl = parsed.data.callbackUrl;
      sourceSiteUrl = parsed.data.sourceSiteUrl;
      payload = parsed.data.payload;
    }

    const auth = await authenticateApiKey(rawKey, moduleKey);
    if (!auth.ok) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status, headers: CORS_HEADERS }
      );
    }

    const org = auth.organization;
    const targetCallbackUrl = callbackUrl || org.webhookUrl || "";

    if (moduleKey === "INVOICE_PAYMENT") {
      let buffer: Buffer;
      let fileName: string;
      let mimeType: string;

      if (uploadedFile) {
        buffer = Buffer.from(await uploadedFile.arrayBuffer());
        fileName = uploadedFile.name;
        mimeType = uploadedFile.type || "application/pdf";
      } else {
        const invNum = String(payload.invoiceNumber || `INV-${Date.now().toString().slice(-4)}`);
        const vendor = String(payload.vendorName || "Sharma Enterprises");
        const poNum = String(payload.poNumber || "PO-8891");
        const total = Number(payload.totalAmount ?? 43300);
        const bank = String(payload.bankAccountNumber || "HDFC-9920184412");
        const gst = String(payload.gstNumber || "27AABCS1429B1Z5");
        const desc = String(payload.description || "Client Website Invoice Submission");
        const invDate = String(payload.invoiceDate || new Date().toISOString().slice(0, 10));
        const dueDate = String(
          payload.dueDate ||
            new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
        );
        const subtotal = Math.round(total / 1.18);
        const tax = Math.max(0, total - subtotal);

        const lines = [
          `TAX INVOICE - ${vendor.toUpperCase()}`,
          `------------------------------------------------------------`,
          `Vendor Name: ${vendor}`,
          `Vendor GSTIN: ${gst}`,
          `Invoice Number: ${invNum}`,
          `Invoice Date: ${invDate}`,
          `Due Date: ${dueDate}`,
          `Purchase Order: ${poNum}`,
          `Currency: INR`,
          `Bank Account: ${bank} (IFSC: HDFC0000123)`,
          `------------------------------------------------------------`,
          `Description: ${desc}`,
          `Line Item 1: ${desc} = Rs. ${subtotal.toLocaleString("en-IN")}`,
          `------------------------------------------------------------`,
          `Subtotal: Rs. ${subtotal.toLocaleString("en-IN")}`,
          `GST (18%): Rs. ${tax.toLocaleString("en-IN")}`,
          `Total Amount: Rs. ${total.toLocaleString("en-IN")}`,
        ];
        buffer = buildSimplePdfBuffer(lines);
        fileName = `${invNum}-client-upload.pdf`;
        mimeType = "application/pdf";
      }

      const uploadsDir = path.join(process.cwd(), "uploads");
      fs.mkdirSync(uploadsDir, { recursive: true });
      const storedName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const relPath = `uploads/${storedName}`;
      fs.writeFileSync(path.join(process.cwd(), relPath), buffer);

      const res = await processUploadedInvoice({
        buffer,
        fileName,
        filePath: relPath,
        mimeType,
        organizationId: org.id,
      });

      await recordUsageCharge({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        moduleKey,
        referenceId: res.invoice.invoiceNumber,
        actionLabel: `Invoice verification via API (${res.invoice.invoiceNumber})`,
        amountInr: auth.pricePerCallInr,
      });

      const decisionPayload = {
        invoiceId: res.invoice.id,
        invoiceNumber: res.invoice.invoiceNumber,
        vendorName: res.invoice.vendorNameRaw,
        totalAmount: res.invoice.totalAmount,
        riskScore: res.risk.score,
        riskLevel: res.risk.level,
        reviewUrl: `/invoices/${res.invoice.id}`,
        failedChecks: res.validationResults
          .filter((v) => v.status !== "PASSED")
          .map((v) => v.ruleName),
        explanation: res.invoice.aiExplanation,
      };

      const ext = await recordExternalRequestAndDispatch({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        workflowType: moduleKey,
        entityId: res.invoice.id,
        externalRefId: externalRefId || res.invoice.invoiceNumber,
        sourceSiteUrl,
        callbackUrl: targetCallbackUrl,
        webhookSecret: org.webhookSecret,
        status: res.invoice.status,
        decisionPayload,
      });

      return NextResponse.json(
        {
          requestId: ext.id,
          entityId: res.invoice.id,
          module: moduleKey,
          status: res.invoice.status,
          allowExecution: ext.allowExecution,
          requiresAuthorityReview: res.invoice.status === "NEEDS_REVIEW",
          revertedToClient: ext.allowExecution,
          chargedInr: auth.pricePerCallInr,
          ...decisionPayload,
        },
        { status: 201, headers: CORS_HEADERS }
      );
    }

    if (moduleKey === "CUSTOMER_REFUND") {
      const customerMessage = String(payload.customerMessage || "");
      if (!customerMessage.trim()) {
        return NextResponse.json(
          { error: "payload.customerMessage is required for CUSTOMER_REFUND" },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const res = await processRefundRequest({
        customerMessage,
        customerNameOverride:
          typeof payload.customerName === "string" ? payload.customerName : undefined,
        customerEmailOverride:
          typeof payload.customerEmail === "string" ? payload.customerEmail : undefined,
        orderIdOverride:
          typeof payload.orderId === "string" ? payload.orderId : undefined,
        requestedAmountOverride:
          typeof payload.requestedAmount === "number" ? payload.requestedAmount : undefined,
        deliveryDateOverride:
          typeof payload.deliveryDate === "string" ? payload.deliveryDate : undefined,
        organizationId: org.id,
      });

      const rr = res.refundRequest;
      await recordUsageCharge({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        moduleKey,
        referenceId: rr.orderNumberRaw,
        actionLabel: `Refund verification via API (${rr.orderNumberRaw})`,
        amountInr: auth.pricePerCallInr,
      });

      const decisionPayload = {
        refundRequestId: rr.id,
        orderNumber: rr.orderNumberRaw,
        requestedAmount: rr.requestedAmount,
        riskScore: res.risk.score,
        riskLevel: res.risk.level,
        reviewUrl: `/refunds/${rr.id}`,
        failedChecks: res.validationResults
          .filter((v) => v.status !== "PASSED")
          .map((v) => v.ruleName),
        explanation: rr.aiExplanation,
      };

      const ext = await recordExternalRequestAndDispatch({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        workflowType: moduleKey,
        entityId: rr.id,
        externalRefId: externalRefId || rr.orderNumberRaw,
        sourceSiteUrl,
        callbackUrl: targetCallbackUrl,
        webhookSecret: org.webhookSecret,
        status: rr.status,
        decisionPayload,
      });

      return NextResponse.json(
        {
          requestId: ext.id,
          entityId: rr.id,
          module: moduleKey,
          status: rr.status,
          allowExecution: ext.allowExecution,
          requiresAuthorityReview: rr.status === "NEEDS_REVIEW",
          revertedToClient: ext.allowExecution,
          chargedInr: auth.pricePerCallInr,
          ...decisionPayload,
        },
        { status: 201, headers: CORS_HEADERS }
      );
    }

    if (moduleKey === "CUSTOMER_REPLY") {
      const messageText = String(payload.messageText || payload.customerMessage || "");
      if (!messageText.trim()) {
        return NextResponse.json(
          { error: "payload.messageText is required for CUSTOMER_REPLY" },
          { status: 400, headers: CORS_HEADERS }
        );
      }

      const reply = await processCustomerReplyPipeline({
        organizationId: org.id,
        channel: String(payload.channel || "CHAT"),
        ticketReference: String(payload.ticketReference || ""),
        customerName: String(payload.customerName || "Customer"),
        customerEmail: String(payload.customerEmail || ""),
        orderNumber: String(payload.orderId || payload.orderNumber || ""),
        messageText,
        simulatedDraft:
          typeof payload.simulatedDraft === "string" ? payload.simulatedDraft : undefined,
        submittedByName: `${org.name} (API Key)`,
      });

      if (!reply) {
        return NextResponse.json(
          { error: "Failed to verify reply" },
          { status: 500, headers: CORS_HEADERS }
        );
      }

      await recordUsageCharge({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        moduleKey,
        referenceId: reply.id,
        actionLabel: `Customer reply verification via API (${reply.category})`,
        amountInr: auth.pricePerCallInr,
      });

      const decisionPayload = {
        replyId: reply.id,
        category: reply.category,
        draftReply: reply.draftReply,
        finalReply: reply.finalReply,
        suggestedSaferReply: reply.suggestedSaferReply,
        riskScore: reply.riskScore,
        riskLevel: reply.riskLevel,
        reviewUrl: `/replies/${reply.id}`,
        failedChecks: reply.validationResults
          .filter((v) => v.status !== "PASSED")
          .map((v) => v.ruleName),
        explanation: reply.aiExplanation,
      };

      const ext = await recordExternalRequestAndDispatch({
        organizationId: org.id,
        apiKeyId: auth.apiKey.id,
        workflowType: moduleKey,
        entityId: reply.id,
        externalRefId: externalRefId || reply.id,
        sourceSiteUrl,
        callbackUrl: targetCallbackUrl,
        webhookSecret: org.webhookSecret,
        status: reply.status,
        decisionPayload,
      });

      return NextResponse.json(
        {
          requestId: ext.id,
          entityId: reply.id,
          module: moduleKey,
          status: reply.status,
          allowExecution: ext.allowExecution,
          requiresAuthorityReview: reply.status === "NEEDS_REVIEW",
          revertedToClient: ext.allowExecution,
          chargedInr: auth.pricePerCallInr,
          ...decisionPayload,
        },
        { status: 201, headers: CORS_HEADERS }
      );
    }

    // CRM_UPDATE
    const rawInputText = String(payload.rawInputText || payload.notes || "");
    if (!rawInputText.trim()) {
      return NextResponse.json(
        { error: "payload.rawInputText is required for CRM_UPDATE" },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const crmUpdate = await processCrmUpdatePipeline({
      organizationId: org.id,
      rawInputText,
      updateType: typeof payload.updateType === "string" ? payload.updateType : undefined,
      accountHint: typeof payload.accountHint === "string" ? payload.accountHint : undefined,
      contactHint: typeof payload.contactHint === "string" ? payload.contactHint : undefined,
      dealIdHint: typeof payload.dealIdHint === "string" ? payload.dealIdHint : undefined,
      actorRole: "SALES_REPRESENTATIVE",
      submittedByName: `${org.name} (API Key)`,
    });

    if (!crmUpdate) {
      return NextResponse.json(
        { error: "Failed to verify CRM update" },
        { status: 500, headers: CORS_HEADERS }
      );
    }

    await recordUsageCharge({
      organizationId: org.id,
      apiKeyId: auth.apiKey.id,
      moduleKey,
      referenceId: crmUpdate.dealCodeRaw || crmUpdate.id,
      actionLabel: `CRM update verification via API (${crmUpdate.updateType})`,
      amountInr: auth.pricePerCallInr,
    });

    const decisionPayload = {
      crmUpdateId: crmUpdate.id,
      dealCode: crmUpdate.dealCodeRaw,
      updateType: crmUpdate.updateType,
      appliedChangesSummary: crmUpdate.appliedChangesSummary,
      riskScore: crmUpdate.riskScore,
      riskLevel: crmUpdate.riskLevel,
      reviewUrl: `/crm/${crmUpdate.id}`,
      failedChecks: crmUpdate.validationResults
        .filter((v) => v.status !== "PASSED")
        .map((v) => v.ruleName),
      explanation: crmUpdate.aiExplanation,
    };

    const ext = await recordExternalRequestAndDispatch({
      organizationId: org.id,
      apiKeyId: auth.apiKey.id,
      workflowType: moduleKey,
      entityId: crmUpdate.id,
      externalRefId: externalRefId || crmUpdate.dealCodeRaw || crmUpdate.id,
      sourceSiteUrl,
      callbackUrl: targetCallbackUrl,
      webhookSecret: org.webhookSecret,
      status: crmUpdate.status,
      decisionPayload,
    });

    return NextResponse.json(
      {
        requestId: ext.id,
        entityId: crmUpdate.id,
        module: moduleKey,
        status: crmUpdate.status,
        allowExecution: ext.allowExecution,
        requiresAuthorityReview: crmUpdate.status === "NEEDS_REVIEW",
        revertedToClient: ext.allowExecution,
        chargedInr: auth.pricePerCallInr,
        ...decisionPayload,
      },
      { status: 201, headers: CORS_HEADERS }
    );
  } catch (err) {
    console.error("POST /api/v1/verify error:", err);
    return NextResponse.json(
      { error: "Failed to process external ProofRun verification" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
