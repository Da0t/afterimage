import { Mastra } from "@mastra/core/mastra";
import { captureReviewWorkflow } from "./workflows/capture-review";
export const mastra = new Mastra({ workflows: { captureReviewWorkflow } });
