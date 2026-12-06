import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getRefundAuditTrail } from "@/lib/services/refund-audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ refundId: string }> }
) {
  try {
    const { refundId } = await context.params;
    const refundRequest = await prisma.refundRequest.findUnique({
      where: { id: refundId },
      select: {
        id: true,
        orderNumberRaw: true,
        customerNameRaw: true,
        productNameRaw: true,
        requestedAmount: true,
        currency: true,
        status: true,
        riskScore: true,
        riskLevel: true,
        createdAt: true,
      },
    });

    if (!refundRequest) {
      return NextResponse.json({ error: "Refund request not found" }, { status: 404 });
    }

    const events = await getRefundAuditTrail(refundId);
    return NextResponse.json({ refundRequest, events });
  } catch (err) {
    console.error("GET /api/refunds/audit/[refundId] error:", err);
    return NextResponse.json(
      { error: "Failed to load refund audit trail" },
      { status: 500 }
    );
  }
}
