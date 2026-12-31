import { fetchMutation } from "convex/nextjs";
import { z } from "zod";
import { reviewCapture } from "@/mastra";
import { captureSchema } from "@/mastra/workflows/capture-review";
import { authorizedRoom, refusal, signedInUser } from "@/server/authorized-room";
import { reportFailure } from "@/server/integrations/monitoring";
import { api } from "../../../../convex/_generated/api";

const input = z.object({
  workspaceId: z.string().max(100).optional(),
  capture: captureSchema,
});

/** Checks a set of measured photos and keeps a usable one for the owner to decide. */
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response("Origin rejected", { status: 403 });
  try {
    await signedInUser();
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: "Choose 1 to 100 photos and say when they were taken." },
        { status: 400 },
      );
    const { workspaceId, capture } = parsed.data;
    const { room, accessToken } = await authorizedRoom(workspaceId);
    const { findings, waiting } = await reviewCapture(capture);
    if (waiting)
      await fetchMutation(
        api.captureReviews.request,
        { workspaceId: room.workspaceId, capture },
        { token: accessToken },
      );
    return Response.json(
      { findings, waiting },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    await reportFailure("capture-review.failed", "check");
    return Response.json(
      { error: "Could not check these photos. Try again." },
      { status: 500 },
    );
  }
}
