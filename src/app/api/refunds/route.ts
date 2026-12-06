import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canCreateRefundRequest, getActiveUser } from "@/lib/auth";
import { DEMO_REFUND_PRESETS } from "@/lib/demo-refunds";
import { processRefundRequest } from "@/lib/services/refund-pipeline";

const ALLOWED_PROOF_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
]);

const MAX_BYTES = 10 * 1024 * 1024;

function sanitizeName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!canCreateRefundRequest(user.role)) {
      return NextResponse.json({ error: "Unauthorized role" }, { status: 403 });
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
      const demoId = formData.get("demoId");
      const msgField = formData.get("customerMessage");
      const nameField = formData.get("customerNameOverride");
      const emailField = formData.get("customerEmailOverride");
      const orderField = formData.get("orderIdOverride");
      const amountField = formData.get("requestedAmountOverride");
      const deliveryField = formData.get("deliveryDateOverride");
      const proofFile = formData.get("proofFile");

      if (typeof demoId === "string" && demoId.trim().length > 0) {
        const preset = DEMO_REFUND_PRESETS.find((p) => p.id === demoId.trim());
        if (!preset) {
          return NextResponse.json({ error: "Unknown demo refund preset." }, { status: 400 });
        }
        customerMessage = preset.customerMessage;
        orderIdOverride = preset.orderIdHint;
        if (preset.proofFileName) {
          const demoPath = path.join(process.cwd(), "public", "demo-refunds", preset.proofFileName);
          if (fs.existsSync(demoPath)) {
            proofFileName = preset.proofFileName;
            proofFilePath = `public/demo-refunds/${preset.proofFileName}`;
            proofMimeType = "image/svg+xml";
          }
        }
      } else {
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
      const body = await request.json().catch(() => null);
      if (body?.demoId) {
        const preset = DEMO_REFUND_PRESETS.find((p) => p.id === String(body.demoId));
        if (!preset) {
          return NextResponse.json({ error: "Unknown demo refund preset." }, { status: 400 });
        }
        customerMessage = preset.customerMessage;
        orderIdOverride = preset.orderIdHint;
        if (preset.proofFileName) {
          const demoPath = path.join(process.cwd(), "public", "demo-refunds", preset.proofFileName);
          if (fs.existsSync(demoPath)) {
            proofFileName = preset.proofFileName;
            proofFilePath = `public/demo-refunds/${preset.proofFileName}`;
            proofMimeType = "image/svg+xml";
          }
        }
      } else {
        customerMessage = typeof body?.customerMessage === "string" ? body.customerMessage.trim() : "";
        customerNameOverride =
          typeof body?.customerNameOverride === "string" ? body.customerNameOverride.trim() : "";
        customerEmailOverride =
          typeof body?.customerEmailOverride === "string" ? body.customerEmailOverride.trim() : "";
        orderIdOverride = typeof body?.orderIdOverride === "string" ? body.orderIdOverride.trim() : "";
        deliveryDateOverride =
          typeof body?.deliveryDateOverride === "string" ? body.deliveryDateOverride.trim() : "";
        if (typeof body?.requestedAmountOverride === "number" && body.requestedAmountOverride > 0) {
          requestedAmountOverride = body.requestedAmountOverride;
        }
      }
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
    const { searchParams } = new URL(request.url);
    const filter = (searchParams.get("filter") || "all").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const refunds = await prisma.refundRequest.findMany({
      where: user.organizationId ? { organizationId: user.organizationId } : undefined,
      include: {
        customer: true,
        order: true,
        validationResults: true,
      },
      orderBy: { createdAt: "desc" },
    });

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

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay = `${item.customerName} ${item.orderId} ${item.productName} ${item.refundReason}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "needs_review":
          return (
            item.status === "NEEDS_REVIEW" ||
            item.status === "INFO_REQUESTED" ||
            item.status === "ESCALATED"
          );
        case "blocked":
          return item.status === "BLOCKED";
        case "auto_approved":
          return item.status === "AUTO_APPROVED";
        case "high_risk":
          return item.riskLevel === "HIGH" || item.riskLevel === "CRITICAL";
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

    return NextResponse.json({ refunds: filtered });
  } catch (err) {
    console.error("GET /api/refunds error:", err);
    return NextResponse.json(
      { error: "Failed to fetch refund requests" },
      { status: 500 }
    );
  }
}
