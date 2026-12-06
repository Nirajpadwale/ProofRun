import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    const refundRequest = await prisma.refundRequest.findUnique({
      where: { id },
      include: {
        customer: true,
        order: true,
        claims: { orderBy: { createdAt: "asc" } },
        evidences: { orderBy: { createdAt: "asc" } },
        validationResults: { orderBy: { createdAt: "asc" } },
        riskAssessment: true,
        approvals: {
          include: { reviewer: true },
          orderBy: { createdAt: "desc" },
        },
        workflowRuns: { orderBy: { startedAt: "desc" }, take: 1 },
      },
    });

    if (!refundRequest) {
      return NextResponse.json({ error: "Refund request not found" }, { status: 404 });
    }

    const previousCustomerRefunds = refundRequest.customerId
      ? await prisma.refundRequest.findMany({
          where: {
            customerId: refundRequest.customerId,
            id: { not: refundRequest.id },
          },
          select: {
            id: true,
            orderNumberRaw: true,
            productNameRaw: true,
            requestedAmount: true,
            currency: true,
            refundReasonRaw: true,
            status: true,
            createdAt: true,
          },
          orderBy: { createdAt: "desc" },
        })
      : [];

    const customerOrders = refundRequest.customerId
      ? await prisma.order.findMany({
          where: { customerId: refundRequest.customerId },
          orderBy: { purchaseDate: "desc" },
        })
      : [];

    return NextResponse.json({
      refundRequest,
      previousCustomerRefunds,
      customerOrders,
    });
  } catch (err) {
    console.error("GET /api/refunds/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load refund details" },
      { status: 500 }
    );
  }
}
