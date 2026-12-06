import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canCreateReplyRequest, getActiveUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { replyCreateJsonSchema } from "@/lib/schemas";
import { rateLimitedResponse } from "@/lib/shared/api-response";
import { extractTextFromBuffer } from "@/lib/pdf";
import { processCustomerReplyPipeline } from "@/lib/services/reply-pipeline";
import {
  ALLOWED_REPLY_MIMES,
  MAX_UPLOAD_BYTES,
  sanitizeUploadFilename,
} from "@/lib/shared/constants";
import { paginateItems, parsePaginationParams } from "@/lib/shared/pagination";

const ALLOWED_MIMES = ALLOWED_REPLY_MIMES;
const MAX_BYTES = MAX_UPLOAD_BYTES;
const sanitizeName = sanitizeUploadFilename;

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canCreateReplyRequest(user.role)) {
      return NextResponse.json(
        { error: "Current role is not authorized to submit customer reply checks." },
        { status: 403 }
      );
    }
    const rl = checkRateLimit(`ai:reply:${user.id}`, 40, 60_000);
    if (!rl.allowed) {
      return rateLimitedResponse(rl.retryAfterSec);
    }

    const contentType = request.headers.get("content-type") || "";
    let channel = "EMAIL";
    let ticketReference = "";
    let customerName = "";
    let customerEmail = "";
    let orderNumber = "";
    let messageText = "";
    let simulatedDraft = "";
    let attachmentFileName = "";
    let attachmentFilePath = "";
    let attachmentMimeType = "";
    let attachmentText = "";
    let imageInput: { base64: string; mimeType: string } | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      channel = String(formData.get("channel") || "EMAIL").trim() || "EMAIL";
      ticketReference = String(formData.get("ticketReference") || "").trim();
      customerName = String(formData.get("customerName") || "").trim();
      customerEmail = String(formData.get("customerEmail") || "").trim();
      orderNumber = String(formData.get("orderNumber") || "").trim();
      messageText = String(formData.get("messageText") || "").trim();
      simulatedDraft = String(formData.get("simulatedDraft") || "").trim();

      const attachment = formData.get("attachment");
      if (attachment instanceof File && attachment.size > 0) {
        if (attachment.size > MAX_BYTES) {
          return NextResponse.json(
            { error: "Attachment exceeds 10 MB limit." },
            { status: 400 }
          );
        }

        const lower = attachment.name.toLowerCase();
        const inferredMime =
          attachment.type ||
          (lower.endsWith(".pdf")
            ? "application/pdf"
            : lower.endsWith(".png")
              ? "image/png"
              : lower.endsWith(".webp")
                ? "image/webp"
                : lower.endsWith(".txt")
                  ? "text/plain"
                  : "image/jpeg");

        if (!ALLOWED_MIMES.has(inferredMime)) {
          return NextResponse.json(
            { error: "Unsupported attachment format. Upload PNG, JPG, WEBP, PDF, or TXT." },
            { status: 400 }
          );
        }

        const buffer = Buffer.from(await attachment.arrayBuffer());
        const uploadsDir = path.join(process.cwd(), "public", "uploads", "replies");
        fs.mkdirSync(uploadsDir, { recursive: true });
        const safeFile = `${Date.now()}-${sanitizeName(attachment.name)}`;
        const absPath = path.join(uploadsDir, safeFile);
        fs.writeFileSync(absPath, buffer);

        attachmentFileName = attachment.name;
        attachmentFilePath = `public/uploads/replies/${safeFile}`;
        attachmentMimeType = inferredMime;

        const extractedAttachment = await extractTextFromBuffer(
          buffer,
          inferredMime,
          attachment.name
        );
        attachmentText = extractedAttachment.text;
        if (extractedAttachment.isImage && inferredMime !== "image/svg+xml") {
          imageInput = {
            base64: buffer.toString("base64"),
            mimeType: inferredMime,
          };
        }
      }
    } else {
      const rawBody = await request.json().catch(() => null);
      const parsed = replyCreateJsonSchema.safeParse(rawBody);
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message || "Invalid reply payload" },
          { status: 400 }
        );
      }
      channel = parsed.data.channel || "EMAIL";
      ticketReference = parsed.data.ticketReference;
      customerName = parsed.data.customerName;
      customerEmail = parsed.data.customerEmail;
      orderNumber = parsed.data.orderNumber;
      messageText = parsed.data.messageText;
      simulatedDraft = parsed.data.simulatedDraft;
    }

    if (!messageText) {
      return NextResponse.json(
        { error: "Please enter or paste a customer message to verify." },
        { status: 400 }
      );
    }

    const reply = await processCustomerReplyPipeline({
      organizationId: user.organizationId,
      channel,
      ticketReference,
      customerName: customerName || "Customer",
      customerEmail,
      orderNumber,
      messageText,
      attachmentFileName,
      attachmentFilePath,
      attachmentMimeType,
      attachmentText,
      imageInput,
      simulatedDraft,
      submittedByName: `${user.name} (${user.role})`,
    });

    return NextResponse.json({ reply }, { status: 201 });
  } catch (err) {
    console.error("POST /api/replies error:", err);
    return NextResponse.json(
      { error: "Failed to process customer reply verification." },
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
        status: { in: ["NEEDS_REVIEW", "REVISION_REQUESTED"] },
      },
      blocked: { organizationId: user.organizationId, status: "BLOCKED" },
      sent: { organizationId: user.organizationId, status: "SENT" },
      high_risk: {
        organizationId: user.organizationId,
        riskLevel: { in: ["HIGH", "CRITICAL"] },
      },
      complaints: { organizationId: user.organizationId, category: "Complaint" },
      escalated: { organizationId: user.organizationId, status: "ESCALATED" },
    };
    const dbWhere = !search ? dbWhereMap[filter] : undefined;

    const [replies, dbTotal] = dbWhere
      ? await Promise.all([
          prisma.customerReply.findMany({
            where: dbWhere,
            include: {
              customerMessage: true,
              customer: true,
              order: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          prisma.customerReply.count({ where: dbWhere }),
        ])
      : [
          await prisma.customerReply.findMany({
            where: { organizationId: user.organizationId },
            include: {
              customerMessage: true,
              customer: true,
              order: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
          }),
          0,
        ];

    const enriched = replies.map((r) => {
      const failedChecks = r.validationResults.filter((v) => v.status === "FAILED");
      const hasUnsupportedPromise = failedChecks.some((v) =>
        [
          "DELIVERY_DATE_VERIFICATION",
          "REFUND_AUTHORITY_CHECK",
          "DISCOUNT_AUTHORITY_CHECK",
          "REPLACEMENT_AUTHORITY_CHECK",
          "NO_UNVERIFIED_CLAIMS",
        ].includes(v.ruleCode)
      );
      const hasPrivacyLegalRisk =
        r.category === "Data-privacy request" ||
        r.category === "Legal or regulatory question" ||
        failedChecks.some(
          (v) => v.ruleCode === "SENSITIVE_DATA_CHECK" || v.ruleCode === "NO_RESTRICTED_ADVICE"
        );

      return {
        id: r.id,
        customerName: r.customer?.name ?? r.customerMessage.customerNameRaw,
        customerEmail: r.customer?.email ?? r.customerMessage.customerEmailRaw,
        channel: r.customerMessage.channel,
        ticketReference: r.customerMessage.ticketReference,
        orderNumber: r.order?.orderNumber ?? r.customerMessage.orderNumberRaw,
        category: r.category,
        sentiment: r.sentiment,
        draftReply: r.draftReply,
        finalReply: r.finalReply,
        riskScore: r.riskScore,
        riskLevel: r.riskLevel,
        status: r.status,
        failedCount: failedChecks.length,
        hasUnsupportedPromise,
        hasPrivacyLegalRisk,
        isHistorical: r.isHistorical,
        sentAt: r.sentAt,
        createdAt: r.createdAt,
      };
    });

    if (dbWhere) {
      const totalPages = Math.max(1, Math.ceil(dbTotal / limit));
      return NextResponse.json({
        replies: enriched,
        pagination: { page: Math.min(page, totalPages), limit, total: dbTotal, totalPages },
      });
    }

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay =
          `${item.customerName} ${item.customerEmail} ${item.orderNumber} ${item.ticketReference} ${item.category} ${item.draftReply}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "unsupported_promise":
          return item.hasUnsupportedPromise;
        case "privacy_legal_risk":
          return item.hasPrivacyLegalRisk;
        case "negative_sentiment":
          return (
            item.sentiment === "Angry" ||
            item.sentiment === "Frustrated" ||
            item.sentiment === "Urgent"
          );
        default:
          return true;
      }
    });

    const paginated = paginateItems(filtered, page, limit);
    return NextResponse.json({
      replies: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    console.error("GET /api/replies error:", err);
    return NextResponse.json({ error: "Failed to fetch customer replies" }, { status: 500 });
  }
}
