import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { canCreateCrmUpdateRequest, getActiveUser } from "@/lib/auth";
import { DEMO_CRM_PRESETS } from "@/lib/demo-crm-presets";
import { crmCreateUpdateSchema } from "@/lib/schemas";
import { processCrmUpdatePipeline } from "@/lib/services/crm-pipeline";

export async function POST(request: Request) {
  try {
    const user = await getActiveUser();
    if (!canCreateCrmUpdateRequest(user.role)) {
      return NextResponse.json(
        { error: "Current role is not authorized to submit CRM update requests." },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const parsed = crmCreateUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid CRM update payload" },
        { status: 400 }
      );
    }

    const { demoId } = parsed.data;
    const preset = demoId ? DEMO_CRM_PRESETS.find((p) => p.id === demoId) : null;

    const rawInputText = preset ? preset.rawInputText : parsed.data.rawInputText.trim();
    const updateType = preset ? preset.updateType : parsed.data.updateType.trim();
    const accountHint = preset ? preset.accountHint : parsed.data.accountHint.trim();
    const contactHint = preset ? preset.contactHint : parsed.data.contactHint.trim();
    const dealIdHint = preset ? preset.dealIdHint : parsed.data.dealIdHint.trim();

    if (!rawInputText) {
      return NextResponse.json(
        { error: "Please enter sales notes, email thread, meeting notes, or a CRM change request." },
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
    const { searchParams } = new URL(request.url);
    const filter = (searchParams.get("filter") || "all").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const updates = await prisma.crmUpdateRequest.findMany({
      where: user.organizationId ? { organizationId: user.organizationId } : undefined,
      include: {
        account: true,
        contact: true,
        deal: true,
        validationResults: true,
      },
      orderBy: { createdAt: "desc" },
    });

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
          u.proposedDealValue > 0
            ? ` · ₹${u.proposedDealValue.toLocaleString("en-IN")}`
            : ""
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

    const filtered = enriched.filter((item) => {
      if (search) {
        const hay = `${item.accountName} ${item.contactName} ${item.dealName} ${item.dealCode} ${item.updateType} ${item.proposedChange}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      switch (filter) {
        case "needs_review":
          return item.status === "NEEDS_REVIEW" || item.status === "REVISION_REQUESTED";
        case "blocked":
          return item.status === "BLOCKED";
        case "auto_approved":
          return item.status === "APPLIED";
        case "high_risk":
          return item.riskLevel === "HIGH" || item.riskLevel === "CRITICAL";
        case "duplicate_risk":
          return item.hasDuplicateRisk;
        case "deal_value_risk":
          return item.hasDealValueRisk;
        case "stage_transition_risk":
          return item.hasStageTransitionRisk;
        case "forecast_impacting":
          return item.affectsForecasting;
        default:
          return true;
      }
    });

    return NextResponse.json({ updates: filtered });
  } catch (err) {
    console.error("GET /api/crm/updates error:", err);
    return NextResponse.json(
      { error: "Failed to fetch CRM update requests" },
      { status: 500 }
    );
  }
}
