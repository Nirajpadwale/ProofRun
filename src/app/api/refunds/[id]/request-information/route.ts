import { handleRefundReviewerDecision } from "@/lib/services/refund-reviewer-action";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleRefundReviewerDecision(request, id, "REQUEST_INFORMATION");
}
