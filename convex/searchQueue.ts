import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
/** The most memories one search returns. */
export const MOST_HITS = 10;

export async function queueSearch(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  memoryId: Id<"memories">,
  force = false,
) {
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace?.searchEnabled && !force) return;
  await ctx.db.insert("searchJobs", {
    workspaceId,
    memoryId,
    status: "queued",
  });
  await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
    workspaceId,
  });
}
