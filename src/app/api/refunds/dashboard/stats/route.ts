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
      `dashboard:${user.organizationId}:refunds`,
      async () => {
        const [refunds, recentEvents] = await Promise.all([
          prisma.refundRequest.findMany({
            where: orgFilter,
            select: {
              id: true,
              status: true,
              requestedAmount: true,
              createdAt: true,
              reviewedAt: true,
            },
          }),
          prisma.refundAuditEvent.findMany({
            where: orgFilter ? { refundRequest: orgFilter } : undefined,
            take: 14,
            orderBy: { createdAt: "desc" },
            include: {
              refundRequest: {
                select: {
                  id: true,
                  orderNumberRaw: true,
                  customerNameRaw: true,
                  status: true,
                  requestedAmount: true,
                },
              },
            },
          }),
        ]);

        const totalRequests = refunds.length;
        const autoApproved = refunds.filter((r) => r.status === "AUTO_APPROVED").length;
        const pendingReview = refunds.filter(
          (r) => r.status === "NEEDS_REVIEW" || r.status === "INFO_REQUESTED"
        ).length;
        const blocked = refunds.filter((r) => r.status === "BLOCKED").length;
        const approvedByHuman = refunds.filter((r) => r.status === "APPROVED").length;
        const rejected = refunds.filter((r) => r.status === "REJECTED").length;
        const escalated = refunds.filter((r) => r.status === "ESCALATED").length;

        const totalValueRequested = refunds.reduce((acc, r) => acc + r.requestedAmount, 0);
        const totalValueApproved = refunds
          .filter((r) => r.status === "AUTO_APPROVED" || r.status === "APPROVED")
          .reduce((acc, r) => acc + r.requestedAmount, 0);
        const fraudulentPreventedAmount = refunds
          .filter((r) => r.status === "BLOCKED" || r.status === "REJECTED")
          .reduce((acc, r) => acc + r.requestedAmount, 0);

        const reviewed = refunds.filter((r) => r.reviewedAt !== null);
        let avgReviewTimeMinutes = 12;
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
          { name: "Auto-approved", value: autoApproved, color: "#16A34A" },
          { name: "Needs review", value: pendingReview, color: "#F59E0B" },
          { name: "Blocked", value: blocked, color: "#DC2626" },
          { name: "Approved", value: approvedByHuman, color: "#2563EB" },
          { name: "Escalated", value: escalated, color: "#7C3AED" },
          { name: "Rejected", value: rejected, color: "#64748B" },
        ].filter((d) => d.value > 0);

        return {
          kpis: {
            totalRequests,
            autoApproved,
            pendingReview,
            blocked,
            approvedByHuman,
            rejected,
            escalated,
            totalValueRequested,
            totalValueApproved,
            fraudulentPreventedAmount,
            avgReviewTimeMinutes,
          },
          outcomeChartData,
          recentActivity: recentEvents.map((ev) => ({
            id: ev.id,
            refundRequestId: ev.refundRequestId,
            orderNumber: ev.refundRequest.orderNumberRaw,
            customerName: ev.refundRequest.customerNameRaw,
            refundStatus: ev.refundRequest.status,
            requestedAmount: ev.refundRequest.requestedAmount,
            actorType: ev.actorType,
            actorName: ev.actorName,
            action: ev.action,
            result: ev.result,
            evidenceReference: ev.evidenceReference,
            createdAt: ev.createdAt,
          })),
        };
      }
    );

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/refunds/dashboard/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load refund dashboard stats" },
      { status: 500 }
    );
  }
}
