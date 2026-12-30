"use node";
import { action, internalAction, env } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { Supermemory } from "supermemory";
import type { Doc } from "./_generated/dataModel";
function client() {
  if (
    env.SUPERMEMORY_FREE_ACCESS_CONFIRMED !== "true" ||
    !env.SUPERMEMORY_API_KEY
  )
    throw new ConvexError("Free search account is not configured");
  return new Supermemory({
    apiKey: env.SUPERMEMORY_API_KEY,
    maxRetries: 0,
    timeoutInSeconds: 15,
  });
}
export const sync = internalAction({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }): Promise<void> => {
    const job = await ctx.runMutation(internal.search.claim, { workspaceId });
    if (!job) return;
    let outcome: "indexed" | "removed" | "failed" = "failed";
    try {
      const api = client(),
        namespace = `afterimage_${workspaceId}`;
      try {
        await api.documents.delete(namespace, { ids: [job.memoryId] });
      } catch (error) {
        if (!(
          error instanceof Error &&
          "statusCode" in error &&
          error.statusCode === 404
        ))
          throw error;
      }
      if (job.note)
        await api.add(namespace, {
          id: job.memoryId,
          content: job.note.text,
          metadata: {
            memoryId: job.memoryId,
            versionId: job.note.versionId,
            revision: job.note.revision ?? 0,
          },
          dreaming: "instant",
        });
      outcome = job.note ? "indexed" : "removed";
    } catch {
      /* Provider errors may include private content: do not log them. */
    }
    await ctx.runMutation(internal.search.finish, {
      jobId: job.jobId,
      attempt: job.attempt,
      outcome,
    });
  },
});
export const search = action({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    query: v.string(),
  },
  handler: async (ctx, args): Promise<Doc<"memories">[]> => {
    await ctx.runQuery(internal.search.context, {
      workspaceId: args.workspaceId,
      versionId: args.versionId,
    });
    if (!args.query.trim() || args.query.length > 500)
      throw new ConvexError("Enter a search under 500 characters");
    const response = await client().search(`afterimage_${args.workspaceId}`, {
      query: args.query,
      limit: 10,
      searchMode: "chunks",
      filter: { field: "versionId", operator: "eq", value: args.versionId },
    });
    const current: Doc<"memories">[] = await ctx.runQuery(
      internal.search.context,
      { workspaceId: args.workspaceId, versionId: args.versionId },
    );
    const results: Doc<"memories">[] = [];
    for (const hit of response.results) {
      const note = current.find(
        (note) =>
          note._id === hit.metadata.memoryId &&
          (note.revision ?? 0) === hit.metadata.revision,
      );
      if (note && !results.some((item) => item._id === note._id))
        results.push(note);
    }
    return results;
  },
});
