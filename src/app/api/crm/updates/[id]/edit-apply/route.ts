import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { crmEditApplySchema } from "@/lib/schemas";
import { executeCrmReviewerAction } from "@/lib/services/crm-reviewer-action";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const user = await getActiveUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const raw = await request.json().catch(() => ({}));
    const parsed = crmEditApplySchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid edited CRM payload" },
        { status: 400 }
      );
    }

    const res = await executeCrmReviewerAction({
      crmUpdateRequestId: id,
      reviewerId: user.id,
      reviewerName: user.name,
      reviewerRole: user.role,
      decision: "EDIT_APPLY",
      edits: {
        dealStage: parsed.data.dealStage || undefined,
        dealValue: parsed.data.dealValue,
        expectedCloseDate: parsed.data.expectedCloseDate || undefined,
        dealOwner: parsed.data.dealOwner || undefined,
        nextAction: parsed.data.nextAction || undefined,
        notes: parsed.data.notes || undefined,
        lossReason: parsed.data.lossReason || undefined,
      },
      comment: parsed.data.comment,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json({ crmUpdate: res.crmUpdate });
  } catch (err) {
    console.error("POST /api/crm/updates/[id]/edit-apply error:", err);
    return NextResponse.json(
      { error: "Failed to edit and apply CRM update" },
      { status: 500 }
    );
  }
}
