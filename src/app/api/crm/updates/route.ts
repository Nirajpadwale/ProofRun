import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canCreateCrmUpdateRequest, getActiveUser } from "@/lib/auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { rateLimitedResponse } from "@/lib/shared/api-response";
import { crmCreateUpdateSchema } from "@/lib/schemas";
import { processCrmUpdatePipeline } from "@/lib/services/crm-pipeline";
import { paginateItems, parsePaginationParams } from "@/lib/shared/pagination";

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    if (!canCreateCrmUpdateRequest(user.role)) {
      return NextResponse.json(
        { error: "Current role is not authorized to submit CRM update requests." },
        { status: 403 }
      );
    }
    const rl = checkRateLimit(`ai:crm:${user.id}`, 40, 60_000);
    if (!rl.allowed) {
      return rateLimitedResponse(rl.retryAfterSec);
    }

    const body = await request.json().catch(() => ({}));
    const parsed = crmCreateUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid CRM update payload" },
        { status: 400 }
      );
    }

    const rawInputText = parsed.data.rawInputText.trim();
    const updateType = parsed.data.updateType.trim();
    const accountHint = parsed.data.accountHint.trim();
    const contactHint = parsed.data.contactHint.trim();
    const dealIdHint = parsed.data.dealIdHint.trim();

    if (!rawInputText) {
      return NextResponse.json(
        {
          error:
            "Please enter sales notes, email thread, meeting notes, or a CRM change request.",
        },
        { status: 400 }
      );
    }

    const crmUpdate = await processCrmUpdatePipeline({
      organizationId: user.organizationId,
      rawInputText,
      updateType: updateType || undefined,
      accountHint: accountHint || undefined,
      contactHint: contactHint || undefined,
      dealIdHint: dealIdHint || undefined,
      actorRole: user.role,
      submittedByName: `${user.name} (${user.role})`,
    });

    return NextResponse.json({ crmUpdate }, { status: 201 });
  } catch (err) {
    console.error("POST /api/crm/updates error:", err);
    return NextResponse.json(
      { error: "Failed to analyze CRM update request." },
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
    const orgScope = user.organizationId ? { organizationId: user.organizationId } : {};

    const dbWhereMap: Record<string, Record<string, unknown>> = {
      all: { ...orgScope },
      needs_review: {
        ...orgScope,
        status: { in: ["NEEDS_REVIEW", "REVISION_REQUESTED"] },
      },
      blocked: { ...orgScope, status: "BLOCKED" },
      auto_approved: { ...orgScope, status: "APPLIED" },
      high_risk: {
        ...orgScope,
        riskLevel: { in: ["HIGH", "CRITICAL"] },
      },
      forecast_impacting: { ...orgScope, affectsForecasting: true },
    };
    const dbWhere = !search ? dbWhereMap[filter] : undefined;

    const [updates, dbTotal] = dbWhere
      ? await Promise.all([
          prisma.crmUpdateRequest.findMany({
            where: dbWhere,
            include: {
              account: true,
              contact: true,
              deal: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * limit,
            take: limit,
          }),
          prisma.crmUpdateRequest.count({ where: dbWhere }),
        ])
      : [
          await prisma.crmUpdateRequest.findMany({
            where: orgScope,
            include: {
              account: true,
              contact: true,
              deal: true,
              validationResults: true,
            },
            orderBy: { createdAt: "desc" },
          }),
          0,
        ];

    const enriched = updates.map((u) => {
      const nonPassChecks = u.validationResults.filter((v) => v.status !== "PASSED");
      const failedCount = u.validationResults.filter((v) => v.status === "FAILED").length;
      const flaggedCount = nonPassChecks.length;

      const hasDuplicateRisk = nonPassChecks.some(
        (v) =>
          v.ruleCode === "DUPLICATE_CONTACT_DETECTION" ||
          v.ruleCode === "DUPLICATE_DEAL_DETECTION"
      );
      const hasDealValueRisk = nonPassChecks.some(
        (v) =>
          v.ruleCode === "DEAL_VALUE_CHANGE_VALIDATION" ||
          v.ruleCode === "DEAL_VALUE_VALIDATION"
      );
      const hasStageTransitionRisk = nonPassChecks.some(
        (v) =>
          v.ruleCode === "STAGE_TRANSITION_VALIDATION" ||
          v.ruleCode === "WON_DEAL_VALIDATION" ||
          v.ruleCode === "LOST_DEAL_VALIDATION" ||
          v.ruleCode === "DEAL_STAGE_VALIDATION"
      );

      const proposedSummary =
        u.appliedChangesSummary ||
        `${u.updateType}${u.proposedStage ? ` · ${u.proposedStage}` : ""}${
          u.proposedDealValue > 0 ? ` · ₹${u.proposedDealValue.toLocaleString("en-IN")}` : ""
        }`;

      return {
        id: u.id,
        accountName: u.account?.name ?? (u.accountNameRaw || "Unmatched Account"),
        contactName: u.contact?.name ?? (u.contactNameRaw || "Not specified"),
        dealName: u.deal?.dealName ?? (u.dealNameRaw || u.dealCodeRaw || "Unlinked Deal"),
        dealCode: u.deal?.dealCode ?? u.dealCodeRaw,
        updateType: u.updateType,
        proposedChange: proposedSummary,
        proposedDealValue: u.proposedDealValue,
        proposedStage: u.proposedStage,
        riskScore: u.riskScore,
        riskLevel: u.riskLevel,
        status: u.status,
        failedCount,
        flaggedCount,
        hasDuplicateRisk,
        hasDealValueRisk,
        hasStageTransitionRisk,
        affectsForecasting: u.affectsForecasting,
        isHistorical: u.isHistorical,
        createdAt: u.createdAt,
      };
    });

    if (dbWhere) {
      const totalPages = Math.max(1, Math.ceil(dbTotal / limit));
      return NextResponse.json({
        updates: enriched,
        pagination: { page: Math.min(page, totalPages), limit, total: dbTotal, totalPages },
      });
    }

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay =
          `${item.accountName} ${item.contactName} ${item.dealName} ${item.dealCode} ${item.updateType} ${item.proposedChange}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "duplicate_risk":
          return item.hasDuplicateRisk;
        case "deal_value_risk":
          return item.hasDealValueRisk;
        case "stage_transition_risk":
          return item.hasStageTransitionRisk;
        default:
          return true;
      }
    });

    const paginated = paginateItems(filtered, page, limit);
    return NextResponse.json({
      updates: paginated.items,
      pagination: paginated.pagination,
    });
  } catch (err) {
    console.error("GET /api/crm/updates error:", err);
    return NextResponse.json(
      { error: "Failed to fetch CRM update requests" },
      { status: 500 }
    );
  }
}
