import { createStep, createWorkflow } from "@mastra/core/workflows";
import { z } from "zod";
import { checkCapture, MOST_PHOTOS } from "../../../convex/lib/capture";

const hash = z.string().regex(/^[0-9a-f]{64}$/);
export const captureSchema = z.object({
  approximateDate: z.string().trim().min(1).max(100),
  photos: z
    .array(
      z.object({
        name: z.string().min(1).max(200),
        sha256: hash,
        width: z.number().int().min(1).max(100_000).optional(),
        height: z.number().int().min(1).max(100_000).optional(),
        look: hash.optional(),
        sharpness: z.number().min(0).max(1e9).optional(),
        takenAt: z
          .string()
          .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
          .optional(),
      }),
    )
    .min(1)
    .max(MOST_PHOTOS),
});
export const checkedSchema = z.object({
  usable: z.boolean(),
  findings: z.array(
    z.object({
      code: z.string(),
      text: z.string(),
      photos: z.array(z.string()),
    }),
  ),
});
const outcome = z.object({
  outcome: z.enum(["sent-back", "approved", "declined"]),
});

const check = createStep({
  id: "check",
  inputSchema: captureSchema,
  outputSchema: checkedSchema,
  execute: async ({ inputData }) => checkCapture(inputData),
});

/** Stops here until the owner of the room decides. A set that cannot work is not asked about. */
const approval = createStep({
  id: "approval",
  inputSchema: checkedSchema,
  outputSchema: outcome,
  suspendSchema: checkedSchema,
  resumeSchema: z.object({ approved: z.boolean() }),
  execute: async ({ inputData, resumeData, suspend }) => {
    if (!inputData.usable) return { outcome: "sent-back" as const };
    if (!resumeData) return await suspend(inputData);
    return {
      outcome: resumeData.approved
        ? ("approved" as const)
        : ("declined" as const),
    };
  },
});

/** Looks at measurements only. It calls no model and no provider. */
export const captureReviewWorkflow = createWorkflow({
  id: "capture-review",
  inputSchema: captureSchema,
  outputSchema: outcome,
})
  .then(check)
  .then(approval)
  .commit();
