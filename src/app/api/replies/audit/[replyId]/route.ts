import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: Request,
  context: { params: Promise<{ replyId: string }> }
) {
  try {
    const { replyId } = await context.params;
    const reply = await prisma.customerReply.findUnique({
      where: { id: replyId },
      include: {
        customerMessage: true,
        customer: true,
        order: true,
        riskAssessment: true,
        auditEvents: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    if (!reply) {
      return NextResponse.json({ error: "Customer reply not found" }, { status: 404 });
    }

    return NextResponse.json({
      reply: {
        id: reply.id,
        category: reply.category,
        status: reply.status,
        riskScore: reply.riskScore,
        riskLevel: reply.riskLevel,
        channel: reply.customerMessage.channel,
        customerName: reply.customer?.name ?? reply.customerMessage.customerNameRaw,
        orderNumber: reply.order?.orderNumber ?? reply.customerMessage.orderNumberRaw,
        createdAt: reply.createdAt,
        processedAt: reply.processedAt,
        sentAt: reply.sentAt,
      },
      events: reply.auditEvents,
    });
  } catch (err) {
    console.error("GET /api/replies/audit/[replyId] error:", err);
    return NextResponse.json(
      { error: "Failed to load reply audit trail" },
      { status: 500 }
    );
  }
}
