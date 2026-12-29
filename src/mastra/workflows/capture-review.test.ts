import { it, expect } from "vitest";
import { captureReviewWorkflow } from "./capture-review";
it("runs a real Mastra review without making provider calls", async () => {
  const run = await captureReviewWorkflow.createRun();
  const result = await run.start({
    inputData: { workspaceId: "test", era: "1999", sourceCount: 3 },
  });
  expect(result.status).toBe("success");
  if (result.status === "success") {
    expect(result.result.status).toBe("needs-review");
    expect(result.result.guidance).toContain("more overlapping");
  }
});
