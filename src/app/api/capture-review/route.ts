import { captureReviewWorkflow } from "@/mastra/workflows/capture-review";
import { authorizedRoom, refusal } from "@/server/authorized-room";
import { reportFailure } from "@/server/integrations/monitoring";
import { z } from "zod";
const input = z.object({
  sourceCount: z.number().int().min(1).max(100),
  era: z.string().trim().min(1).max(100),
});
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response("Origin rejected", { status: 403 });
  try {
    const { room } = await authorizedRoom();
    const parsed = input.safeParse(await request.json().catch(() => null));
    if (!parsed.success)
      return Response.json(
        { error: "Choose a date group and 1 to 100 photos." },
        { status: 400 },
      );
    const run = await captureReviewWorkflow.createRun();
    const result = await run.start({
      inputData: { workspaceId: room.workspaceId, ...parsed.data },
    });
    if (result.status !== "success") throw new Error("Review failed");
    return Response.json(
      { guidance: result.result.guidance },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    await reportFailure("generation.failed");
    return Response.json(
      { error: "Could not review this capture. Try again." },
      { status: 500 },
    );
  }
}
