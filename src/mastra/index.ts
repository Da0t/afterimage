import { Mastra } from "@mastra/core/mastra";
import { InMemoryStore } from "@mastra/core/storage";
import type { z } from "zod";
import type { Capture } from "../../convex/lib/capture";
import {
  captureReviewWorkflow,
  checkedSchema,
  type captureSchema,
} from "./workflows/capture-review";

// Mastra otherwise tells its makers about the machine and project it runs in.
process.env.MASTRA_TELEMETRY_DISABLED ??= "1";

export const mastra = new Mastra({
  workflows: { captureReviewWorkflow },
  // Holds a run while a request is being answered. Lasting state is in Convex.
  storage: new InMemoryStore(),
  logger: false,
});

async function withRun<Result>(
  answer: (
    run: Awaited<ReturnType<typeof captureReviewWorkflow.createRun>>,
  ) => Promise<Result>,
) {
  const workflow = mastra.getWorkflow("captureReviewWorkflow");
  const run = await workflow.createRun();
  try {
    return await answer(run);
  } finally {
    await workflow.deleteWorkflowRunById(run.runId);
  }
}

/** Runs the check up to the owner's decision. */
export async function reviewCapture(capture: z.infer<typeof captureSchema>) {
  return await withRun(async (run) => {
    const result = await run.start({ inputData: capture });
    const checked = result.steps.check;
    if (checked?.status !== "success") throw new Error("Check failed");
    return {
      ...checkedSchema.parse(checked.output),
      waiting: result.status === "suspended",
    };
  });
}

/**
 * Continues a paused review. The run that paused may be long gone, along with
 * its server, so a new one retraces the check from the stored measurements,
 * which always gives the same result, and goes on with the decision.
 */
export async function decideCapture(capture: Capture, approved: boolean) {
  return await withRun(async (run) => {
    const paused = await run.start({ inputData: capture });
    if (paused.status !== "suspended") throw new Error("Nothing to decide");
    const result = await run.resume({
      step: "approval",
      resumeData: { approved },
    });
    if (result.status !== "success") throw new Error("Decision failed");
    return result.result.outcome;
  });
}
