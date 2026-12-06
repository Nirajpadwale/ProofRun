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
      `dashboard:${user.organizationId}:crm`,
      async () => {
        const [updates, validations, recentEvents] = await Promise.all([
          prisma.crmUpdateRequest.findMany({
            where: orgFilter,
            select: {
              id: true,
              status: true,
              updateType: true,
              affectsForecasting: true,
              createdAt: true,
              reviewedAt: true,
              appliedAt: true,
            },
          }),
          prisma.crmUpdateValidationResult.findMany({
            where: {
              status: { in: ["FAILED", "NEEDS_REVIEW"] },
              ...(orgFilter ? { crmUpdateRequest: orgFilter } : {}),
            },
            select: {
              crmUpdateRequestId: true,
              ruleCode: true,
            },
          }),
          prisma.crmUpdateAuditEvent.findMany({
            where: orgFilter ? { crmUpdateRequest: orgFilter } : undefined,
            take: 14,
            orderBy: { createdAt: "desc" },
            include: {
              crmUpdateRequest: {
                select: {
                  id: true,
                  accountNameRaw: true,
                  dealCodeRaw: true,
                  updateType: true,
                  status: true,
                  riskScore: true,
                },
              },
            },
          }),
        ]);

        const totalAnalyzed = updates.length;
        const autoApplied = updates.filter(
          (u) => u.status === "APPLIED" && u.reviewedAt === null
        ).length;
        const totalApplied = updates.filter((u) => u.status === "APPLIED").length;
        const pendingReview = updates.filter(
          (u) => u.status === "NEEDS_REVIEW" || u.status === "REVISION_REQUESTED"
        ).length;
        const blocked = updates.filter((u) => u.status === "BLOCKED").length;
        const escalated = updates.filter((u) => u.status === "ESCALATED").length;
        const rejected = updates.filter((u) => u.status === "REJECTED").length;

        const duplicateIds = new Set(
          validations
            .filter(
              (v) =>
                v.ruleCode === "DUPLICATE_CONTACT_DETECTION" ||
                v.ruleCode === "DUPLICATE_DEAL_DETECTION"
            )
            .map((v) => v.crmUpdateRequestId)
        );

        const dealValueChangeIds = new Set(
          validations
            .filter(
              (v) =>
                v.ruleCode === "DEAL_VALUE_CHANGE_VALIDATION" ||
                v.ruleCode === "DEAL_VALUE_VALIDATION"
            )
            .map((v) => v.crmUpdateRequestId)
        );

        const forecastChangesPrevented = updates.filter(
          (u) =>
            u.affectsForecasting &&
            (u.status === "BLOCKED" ||
              u.status === "NEEDS_REVIEW" ||
              u.status === "REJECTED")
        ).length;

        const reviewed = updates.filter((u) => u.reviewedAt !== null);
        let avgReviewTimeMinutes = 7;
        if (reviewed.length > 0) {
          const totalMins = reviewed.reduce((acc, u) => {
            const diffMs = Math.max(
              60000,
              (u.reviewedAt?.getTime() ?? u.createdAt.getTime()) - u.createdAt.getTime()
            );
            return acc + diffMs / 60000;
          }, 0);
          avgReviewTimeMinutes = Math.max(1, Math.round(totalMins / reviewed.length));
        }

        const outcomeChartData = [
          { name: "Applied", value: totalApplied, color: "#16A34A" },
          { name: "Needs review", value: pendingReview, color: "#F59E0B" },
          { name: "Blocked", value: blocked, color: "#DC2626" },
          { name: "Escalated", value: escalated, color: "#7C3AED" },
          { name: "Rejected", value: rejected, color: "#64748B" },
        ].filter((d) => d.value > 0);

        return {
          kpis: {
            totalAnalyzed,
            autoApplied,
            totalApplied,
            pendingReview,
            blocked,
            escalated,
            rejected,
            duplicatesDetected: duplicateIds.size,
            dealValueChangesReviewed: dealValueChangeIds.size,
            forecastChangesPrevented,
            avgReviewTimeMinutes,
          },
          outcomeChartData,
          recentActivity: recentEvents.map((ev) => ({
            id: ev.id,
            crmUpdateRequestId: ev.crmUpdateRequestId,
            actorType: ev.actorType,
            actorName: ev.actorName,
            action: ev.action,
            result: ev.result,
            evidenceReference: ev.evidenceReference,
            createdAt: ev.createdAt,
            crmUpdate: {
              id: ev.crmUpdateRequest.id,
              accountName: ev.crmUpdateRequest.accountNameRaw,
              dealCode: ev.crmUpdateRequest.dealCodeRaw,
              updateType: ev.crmUpdateRequest.updateType,
              status: ev.crmUpdateRequest.status,
              riskScore: ev.crmUpdateRequest.riskScore,
            },
          })),
        };
      }
    );

    return NextResponse.json(payload);
  } catch (err) {
    console.error("GET /api/crm/dashboard/stats error:", err);
    return NextResponse.json(
      { error: "Failed to load CRM dashboard stats" },
      { status: 500 }
    );
  }
}
