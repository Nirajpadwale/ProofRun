import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ updateId: string }> }
) {
  try {
    const { updateId } = await context.params;
    const crmUpdate = await prisma.crmUpdateRequest.findUnique({
      where: { id: updateId },
      include: {
        account: true,
        contact: true,
        deal: true,
        auditEvents: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!crmUpdate) {
      return NextResponse.json(
        { error: "CRM update request not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({
      crmUpdate: {
        id: crmUpdate.id,
        updateType: crmUpdate.updateType,
        status: crmUpdate.status,
        riskScore: crmUpdate.riskScore,
        riskLevel: crmUpdate.riskLevel,
        accountName: crmUpdate.account?.name ?? crmUpdate.accountNameRaw,
        dealCode: crmUpdate.deal?.dealCode ?? crmUpdate.dealCodeRaw,
        createdAt: crmUpdate.createdAt,
        processedAt: crmUpdate.processedAt,
        appliedAt: crmUpdate.appliedAt,
      },
      events: crmUpdate.auditEvents,
    });
  } catch (err) {
    console.error("GET /api/crm/audit/[updateId] error:", err);
    return NextResponse.json(
      { error: "Failed to load CRM audit trail" },
      { status: 500 }
    );
  }
}
