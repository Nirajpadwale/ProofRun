import { NextResponse } from "next/server";
import { getActiveUser } from "@/lib/auth";
import { replyEditSendSchema } from "@/lib/schemas";
import { executeReplyReviewerAction } from "@/lib/services/reply-reviewer-action";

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
    const parsed = replyEditSendSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid edited reply text" },
        { status: 400 }
      );
    }

    const res = await executeReplyReviewerAction({
      customerReplyId: id,
      reviewerId: user.id,
      reviewerName: user.name,
      reviewerRole: user.role,
      decision: "EDIT_SEND",
      finalReplyText: parsed.data.finalReplyText,
      comment: parsed.data.comment,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: res.status });
    }

    return NextResponse.json({ reply: res.reply });
  } catch (err) {
    console.error("POST /api/replies/[id]/edit-send error:", err);
    return NextResponse.json(
      { error: "Failed to verify and send edited reply" },
      { status: 500 }
    );
  }
}
