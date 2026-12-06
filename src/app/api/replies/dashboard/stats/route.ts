import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { getCachedOrCompute } from "@/lib/cache";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const orgFilter = { organizationId: user.organizationId };

    const payload = await getCachedOrCompute(
      `dashboard:${user.organizationId}:replies`,
      async () => {
        const [replies, validations, recentEvents] = await Promise.all([
          prisma.customerReply.findMany({
            where: orgFilter,
            select: {
              id: true,
              status: true,
              riskLevel: true,
              createdAt: true,
              reviewedAt: true,
              sentAt: true,
            },
          }),
          prisma.replyValidationResult.findMany({
            where: {
              status: "FAILED",
              ...(orgFilter ? { customerReply: orgFilter } : {}),
            },
            select: {
              customerReplyId: true,
              ruleCode: true,
            },
          }),
          prisma.replyAuditEvent.findMany({
            where: orgFilter ? { customerReply: orgFilter } : undefined,
            take: 14,
            orderBy: { createdAt: "desc" },
            include: {
              customerReply: {
                select: {
                  id: true,
                  category: true,
                  status: true,
                  riskScore: true,
                  customerMessage: {
                    select: {
                      customerNameRaw: true,
                      orderNumberRaw: true,
                      channel: true,
                    },
                  },
                },
              },
            },
          }),
        ]);

        const totalMessages = replies.length;
        const autoSent = replies.filter(
          (r) => r.status === "SENT" && r.reviewedAt === null
        ).length;
        const totalSent = replies.filter((r) => r.status === "SENT").length;
        const needsReview = replies.filter(
          (r) => r.status === "NEEDS_REVIEW" || r.status === "REVISION_REQUESTED"
        ).length;
        const blocked = replies.filter((r) => r.status === "BLOCKED").length;
        const escalated = replies.filter((r) => r.status === "ESCALATED").length;
        const rejected = replies.filter((r) => r.status === "REJECTED").length;

        const blockedPromiseReplyIds = new Set(
          validations
            .filter((v) =>
              [
                "DELIVERY_DATE_VERIFICATION",
                "REFUND_AUTHORITY_CHECK",
                "DISCOUNT_AUTHORITY_CHECK",
                "REPLACEMENT_AUTHORITY_CHECK",
              ].includes(v.ruleCode)
            )
            .map((v) => v.customerReplyId)
        );
        const unsafePromisesPrevented = blockedPromiseReplyIds.size;

        const piiBlockedReplyIds = new Set(
          validations
            .filter(
              (v) =>
                v.ruleCode === "SENSITIVE_DATA_CHECK" ||
                v.ruleCode === "NO_RESTRICTED_ADVICE"
            )
            .map((v) => v.customerReplyId)
        );
        const sensitiveDataLeaksPrevented = piiBlockedReplyIds.size;

        const reviewed = replies.filter((r) => r.reviewedAt !== null);
        let avgReviewTimeMinutes = 6;
        if (reviewed.length > 0) {
          const totalMins = reviewed.reduce((acc, r) => {
            const diffMs = Math.max(
              60000,
              (r.reviewedAt?.getTime() ?? r.createdAt.getTime()) - r.createdAt.getTime()
            );
            return acc + diffMs / 60000;
          }, 0);
          avgReviewTimeMinutes = Math.max(1, Math.round(totalMins / reviewed.length));
        }

        const outcomeChartData = [
          { name: "Sent", value: totalSent, color: "#16A34A" },
          { name: "Needs review", value: needsReview, color: "#F59E0B" },
          { name: "Blocked", value: blocked, color: "#DC2626" },
          { name: "Escalated", value: escalated, color: "#7C3AED" },
          { name: "Rejected", value: rejected, color: "#64748B" },
        ].filter((d) => d.value > 0);

        return {
          kpis: {
            totalMessages,
            autoSent,
            totalSent,
            needsReview,
            blocked,
            escalated,
            rejected,
            unsafePromisesPrevented,
            sensitiveDataLeaksPrevented,
            avgReviewTimeMinutes,
          },
          outcomeChartData,
          recentActivity: recentEvents.map((ev) => ({
            id: ev.id,
            customerReplyId: ev.customerReplyId,
            actorType: ev.actorType,
            actorName: ev.actorName,
            action: ev.action,
            result: ev.result,
            evidenceReference: ev.evidenceReference,
            createdAt: ev.createdAt,
            reply: {
              id: ev.customerReply.id,
              category: ev.customerReply.category,
              status: ev.customerReply.status,
              customerName: ev.customerReply.customerMessage.customerNameRaw,
              orderNumber: ev.customerReply.customerMessage.orderNumberRaw,
              channel: ev.customerReply.customerMessage.channel,
            },
          })),
        };
      }
    );

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/replies/dashboard/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load Reply Guard stats" },
      { status: 500 }
    );
  }
}
