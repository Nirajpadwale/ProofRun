import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { reviewerDecisionSchema } from "@/lib/schemas";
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
    const parsed = reviewerDecisionSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const res = await executeCrmReviewerAction({
      crmUpdateRequestId: id,
      reviewerId: user.id,
      reviewerName: user.name,
      reviewerRole: user.role,
      decision: "REQUEST_REVISION",
      comment: parsed.data.comment || "Revision requested before applying CRM change.",
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json({ crmUpdate: res.crmUpdate });
  } catch (err) {
    console.error("POST /api/crm/updates/[id]/request-revision error:", err);
    return NextResponse.json(
      { error: "Failed to request revision on CRM update" },
      { status: 500 }
    );
  }
}
