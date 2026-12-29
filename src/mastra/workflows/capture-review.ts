import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
const input = z.object({
  workspaceId: z.string().min(1),
  era: z.string().min(1),
  sourceCount: z.number().int().min(1).max(100),
});
const output = z.object({
  workspaceId: z.string(),
  era: z.string(),
  sourceCount: z.number(),
  status: z.literal("needs-review"),
  guidance: z.string(),
});
const review = createStep({
  id: "capture-review",
  inputSchema: input,
  outputSchema: output,
  execute: async ({ inputData }) => ({
    ...inputData,
    status: "needs-review" as const,
    guidance:
      inputData.sourceCount < 8
        ? "Request more overlapping views before reconstruction."
        : "Review overlap and era consistency, then obtain cost and upload approval.",
  }),
});
// Advisory only. Convex will own durable job state; no retries, uploads or paid calls here.
export const captureReviewWorkflow = createWorkflow({
  id: "capture-review",
  inputSchema: input,
  outputSchema: output,
})
  .then(review)
  .commit();
