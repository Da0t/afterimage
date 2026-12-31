import { fetchMutation, fetchQuery } from "convex/nextjs";
import { z } from "zod";
import { decideCapture } from "@/mastra";
import { refusal, signedInUser } from "@/server/authorized-room";
import { reportFailure } from "@/server/integrations/monitoring";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";

const input = z.object({ approved: z.boolean() });

/** The owner's decision, which continues the review where it paused. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response("Origin rejected", { status: 403 });
  try {
    const { accessToken: token } = await signedInUser();
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: "Approve the photos or turn them down." },
        { status: 400 },
      );
    const reviewId = (await params).id as Id<"generationJobs">;
    const capture = await fetchQuery(
      api.captureReviews.forDecision,
      { reviewId },
      { token },
    );
    const outcome = await decideCapture(capture, parsed.data.approved);
    // Checks the owner and the state again, so two decisions cannot both count.
    await fetchMutation(
      api.captureReviews.decide,
      { reviewId, approved: outcome === "approved" },
      { token },
    );
    return Response.json(
      { outcome },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    await reportFailure("capture-review.failed", "decision");
    return Response.json(
      { error: "Could not save this decision. Try again." },
      { status: 500 },
    );
  }
}
