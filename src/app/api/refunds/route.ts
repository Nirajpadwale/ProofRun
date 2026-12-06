import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canCreateRefundRequest, getActiveUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { refundCreateJsonSchema } from "@/lib/schemas";
import { rateLimitedResponse } from "@/lib/shared/api-response";
import { processRefundRequest } from "@/lib/services/refund-pipeline";
import {
  ALLOWED_PROOF_MIMES,
  MAX_UPLOAD_BYTES,
  sanitizeUploadFilename,
} from "@/lib/shared/constants";
import { paginateItems, parsePaginationParams } from "@/lib/shared/pagination";

const MAX_BYTES = MAX_UPLOAD_BYTES;
const sanitizeName = sanitizeUploadFilename;

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canCreateRefundRequest(user.role)) {
      return NextResponse.json({ error: "Unauthorized role" }, { status: 403 });
    }
    const rl = checkRateLimit(`upload:refund:${user.id}`, 40, 60_000);
    if (!rl.allowed) {
      return rateLimitedResponse(rl.retryAfterSec);
    }

    const contentType = request.headers.get("content-type") || "";
    let customerMessage = "";
    let customerNameOverride = "";
    let customerEmailOverride = "";
    let orderIdOverride = "";
    let requestedAmountOverride: number | undefined;
    let deliveryDateOverride = "";
    let proofFileName = "";
    let proofFilePath = "";
    let proofMimeType = "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const msgField = formData.get("customerMessage");
      const nameField = formData.get("customerNameOverride");
      const emailField = formData.get("customerEmailOverride");
      const orderField = formData.get("orderIdOverride");
      const amountField = formData.get("requestedAmountOverride");
      const deliveryField = formData.get("deliveryDateOverride");
      const proofFile = formData.get("proofFile");

      customerMessage = typeof msgField === "string" ? msgField.trim() : "";
      customerNameOverride = typeof nameField === "string" ? nameField.trim() : "";
      customerEmailOverride = typeof emailField === "string" ? emailField.trim() : "";
      orderIdOverride = typeof orderField === "string" ? orderField.trim() : "";
      deliveryDateOverride = typeof deliveryField === "string" ? deliveryField.trim() : "";
      if (typeof amountField === "string" && amountField.trim()) {
        const parsedAmt = Number.parseFloat(amountField.trim());
        if (Number.isFinite(parsedAmt) && parsedAmt > 0) {
          requestedAmountOverride = parsedAmt;
        }
      }

      if (proofFile instanceof File && proofFile.size > 0) {
        if (proofFile.size > MAX_BYTES) {
          return NextResponse.json(
            { error: "Proof attachment exceeds 10 MB limit." },
            { status: 400 }
          );
        }
        const lower = proofFile.name.toLowerCase();
        const inferredMime =
          proofFile.type ||
          (lower.endsWith(".png")
            ? "image/png"
            : lower.endsWith(".webp")
              ? "image/webp"
              : lower.endsWith(".svg")
                ? "image/svg+xml"
                : lower.endsWith(".pdf")
                  ? "application/pdf"
                  : lower.endsWith(".jpg") || lower.endsWith(".jpeg")
                    ? "image/jpeg"
                    : "");

        if (!ALLOWED_PROOF_MIMES.has(inferredMime)) {
          return NextResponse.json(
            { error: "Unsupported proof file type. Upload PNG, JPG, WEBP, SVG, or PDF." },
            { status: 400 }
          );
        }

        const buffer = Buffer.from(await proofFile.arrayBuffer());
        const uploadsDir = path.join(process.cwd(), "uploads");
        fs.mkdirSync(uploadsDir, { recursive: true });
        const storedName = `${Date.now()}-${sanitizeName(proofFile.name)}`;
        const relativePath = `uploads/${storedName}`;
        fs.writeFileSync(path.join(process.cwd(), relativePath), buffer);

        proofFileName = proofFile.name;
        proofFilePath = relativePath;
        proofMimeType = inferredMime;
      }
    } else {
      const rawBody = await request.json().catch(() => null);
      const parsed = refundCreateJsonSchema.safeParse(rawBody);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid refund payload" },
          { status: 400 }
        );
      }
      customerMessage = parsed.data.customerMessage;
      customerNameOverride = parsed.data.customerNameOverride;
      customerEmailOverride = parsed.data.customerEmailOverride;
      orderIdOverride = parsed.data.orderIdOverride;
      deliveryDateOverride = parsed.data.deliveryDateOverride;
      requestedAmountOverride = parsed.data.requestedAmountOverride;
    }

    if (!customerMessage || customerMessage.length < 10) {
      return NextResponse.json(
        { error: "Please enter or paste a customer refund message (at least 10 characters)." },
        { status: 400 }
      );
    }

    const result = await processRefundRequest({
      customerMessage,
      customerNameOverride,
      customerEmailOverride,
      orderIdOverride,
      requestedAmountOverride,
      deliveryDateOverride,
      proofFileName,
      proofFilePath,
      proofMimeType,
      organizationId: user.organizationId,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/refunds error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze refund request." },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { searchParams } = new URL(request.url);
    const filter = (searchParams.get("filter") || "all").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const { page, limit } = parsePaginationParams(searchParams);

    const dbWhereMap: Record<string, Record<string, unknown>> = {
      all: { organizationId: user.organizationId },
      needs_review: {
        organizationId: user.organizationId,
        status: { in: ["NEEDS_REVIEW", "INFO_REQUESTED", "ESCALATED"] },
      },
      blocked: { organizationId: user.organizationId, status: "BLOCKED" },
      auto_approved: { organizationId: user.organizationId, status: "AUTO_APPROVED" },
      high_risk: {
        organizationId: user.organizationId,
        riskLevel: { in: ["HIGH", "CRITICAL"] },
      },
    };
    const dbWhere = !search ? dbWhereMap[filter] : undefined;

    const [refunds, dbTotal] = dbWhere
      ? await Promise.all([
          prisma.refundRequest.findMany({
            where: dbWhere,
            include: {
              customer: true,
              order: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          prisma.refundRequest.count({ where: dbWhere }),
        ])
      : [
          await prisma.refundRequest.findMany({
            where: { organizationId: user.organizationId },
            include: {
              customer: true,
              order: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
          }),
          0,
        ];

    const enriched = refunds.map((r) => {
      const failedChecks = r.validationResults.filter((v) => v.status === "FAILED");
      const hasDuplicateRisk = failedChecks.some((v) => v.ruleCode === "DUP_REFUND");
      const hasMissingEvidence = failedChecks.some((v) => v.ruleCode === "MISSING_EVIDENCE");
      const hasAboveLimit = failedChecks.some((v) => v.ruleCode === "REFUND_LIMIT");

      return {
        id: r.id,
        customerName: r.customer?.name ?? r.customerNameRaw,
        orderId: r.order?.orderNumber ?? r.orderNumberRaw,
        productName: r.order?.productName ?? r.productNameRaw,
        requestedAmount: r.requestedAmount,
        currency: r.currency,
        refundReason: r.refundReasonRaw,
        riskScore: r.riskScore,
        riskLevel: r.riskLevel,
        status: r.status,
        failedCount: failedChecks.length,
        hasDuplicateRisk,
        hasMissingEvidence,
        hasAboveLimit,
        isHistorical: r.isHistorical,
        createdAt: r.createdAt,
      };
    });

    if (dbWhere) {
      const totalPages = Math.max(1, Math.ceil(dbTotal / limit));
      return NextResponse.json({
        refunds: enriched,
        pagination: { page: Math.min(page, totalPages), limit, total: dbTotal, totalPages },
      });
    }

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay =
          `${item.customerName} ${item.orderId} ${item.productName} ${item.refundReason}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "duplicate_risk":
          return item.hasDuplicateRisk;
        case "missing_evidence":
          return item.hasMissingEvidence;
        case "above_limit":
          return item.hasAboveLimit;
        default:
          return true;
      }
    });

    const paginated = paginateItems(filtered, page, limit);
    return NextResponse.json({
      refunds: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    console.error("GET /api/refunds error:", err);
    return NextResponse.json({ error: "Failed to fetch refund requests" }, { status: 500 });
  }
}
