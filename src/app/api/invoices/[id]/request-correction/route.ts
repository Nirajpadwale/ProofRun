import { handleReviewerDecision } from "@/lib/services/reviewer-action";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  return handleReviewerDecision(request, id, "REQUEST_CORRECTION");
}
