import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashApiKey } from "@/lib/services/saas-gateway";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key, Authorization",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  try {
    const { requestId } = await context.params;
    const rawKey = (
      request.headers.get("x-api-key") ||
      request.headers.get("authorization") ||
      ""
    )
      .replace(/^Bearer\s+/i, "")
      .trim();

    if (!rawKey) {
      return NextResponse.json(
        { error: "Missing x-api-key header" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const key = await prisma.apiKey.findUnique({
      where: { keyHash: hashApiKey(rawKey) },
    });
    if (!key || key.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "Invalid or revoked API key" },
        { status: 401, headers: CORS_HEADERS }
      );
    }

    const ext = await prisma.externalVerificationRequest.findFirst({
      where: {
        id: requestId,
        organizationId: key.organizationId,
      },
      include: {
        webhookDeliveries: {
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });

    if (!ext) {
      return NextResponse.json(
        { error: "External verification request not found" },
        { status: 404, headers: CORS_HEADERS }
      );
    }

    let initialDecision: Record<string, unknown> = {};
    let finalDecision: Record<string, unknown> = {};
    try {
      initialDecision = JSON.parse(ext.initialDecisionJson || "{}");
    } catch {
      initialDecision = {};
    }
    try {
      finalDecision = JSON.parse(ext.finalDecisionJson || "{}");
    } catch {
      finalDecision = {};
    }

    return NextResponse.json(
      {
        requestId: ext.id,
        module: ext.workflowType,
        entityId: ext.entityId,
        externalRefId: ext.externalRefId,
        status: ext.status,
        allowExecution: ext.allowExecution,
        revertedToClient: ext.revertedAt !== null,
        revertedAt: ext.revertedAt,
        initialDecision,
        finalDecision,
        webhookDeliveries: ext.webhookDeliveries,
      },
      { headers: CORS_HEADERS }
    );
  } catch (err) {
    console.error("GET /api/v1/requests/[requestId] error:", err);
    return NextResponse.json(
      { error: "Failed to check external request status" },
      { status: 500, headers: CORS_HEADERS }
    );
  }
}
