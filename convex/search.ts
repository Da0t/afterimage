import {
  query,
  mutation,
  internalQuery,
  internalMutation,
} from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { requireMember, requireOwner, requireVersion } from "./lib/access";
import { queueSearch } from "./searchQueue";

/** Longer than a run can take: at most two provider calls of 15 seconds each. */
const RUN_LIMIT_MS = 3 * 60 * 1000;

export const state = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { membership } = await requireMember(ctx, workspaceId);
    const workspace = await ctx.db.get("workspaces", workspaceId);
    const blocked = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "blocked"),
      )
      .first();
    const pending = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "queued"),
      )
      .first();
    return {
      enabled: !!workspace?.searchEnabled,
      owner: membership.role === "owner",
      blocked: !!blocked,
      pending: !!pending,
    };
  },
});
export const setEnabled = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    enabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireOwner(ctx, args.workspaceId);
    await requireVersion(ctx, args.workspaceId, args.versionId);
    await ctx.db.patch("workspaces", args.workspaceId, {
      searchEnabled: args.enabled,
    });
    if (args.enabled) {
      const notes = await ctx.db
        .query("memories")
        .withIndex("by_workspace_version", (q) =>
          q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
        )
        .order("desc")
        .take(100);
      for (const note of notes)
        await queueSearch(ctx, args.workspaceId, note._id);
    } else
      await ctx.scheduler.runAfter(0, internal.search.clear, {
        workspaceId: args.workspaceId,
        cursor: null,
      });
  },
});
export const clear = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    cursor: v.union(v.string(), v.null()),
  },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("searchDocs")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .paginate({ numItems: 30, cursor: args.cursor });
    for (const doc of page.page)
      await queueSearch(ctx, args.workspaceId, doc.memoryId, true);
    if (!page.isDone)
      await ctx.scheduler.runAfter(0, internal.search.clear, {
        workspaceId: args.workspaceId,
        cursor: page.continueCursor,
      });
  },
});
export const context = internalQuery({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args): Promise<Doc<"memories">[]> => {
    await requireMember(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (!workspace?.searchEnabled)
      throw new ConvexError("Search is not enabled");
    await requireVersion(ctx, args.workspaceId, args.versionId);
    return await ctx.db
      .query("memories")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
      )
      .order("desc")
      .take(100);
  },
});
/** Takes the next queued job. One job runs at a time in each workspace. */
export const claim = internalMutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const running = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "running"),
      )
      .first();
    if (running) return null;
    const job = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "queued"),
      )
      .first();
    if (!job) return null;
    const attempt = (job.attempts ?? 0) + 1;
    await ctx.db.patch("searchJobs", job._id, {
      status: "running",
      startedAt: Date.now(),
      attempts: attempt,
    });
    // If the run dies without reporting back, this frees the queue.
    await ctx.scheduler.runAfter(RUN_LIMIT_MS, internal.search.finish, {
      jobId: job._id,
      attempt,
      outcome: "failed",
    });
    const workspace = await ctx.db.get("workspaces", workspaceId);
    const memory = await ctx.db.get("memories", job.memoryId);
    const note =
      workspace?.searchEnabled && memory?.workspaceId === workspaceId
        ? memory
        : null;
    if (note) {
      // Recorded before the provider is called, so a copy is never untracked.
      const tracked = await ctx.db
        .query("searchDocs")
        .withIndex("by_memory", (q) => q.eq("memoryId", job.memoryId))
        .first();
      if (!tracked)
        await ctx.db.insert("searchDocs", {
          workspaceId,
          memoryId: job.memoryId,
        });
    }
    return { jobId: job._id, attempt, memoryId: job.memoryId, note };
  },
});
/** Records the result of a run and starts the next job, whatever the result. */
export const finish = internalMutation({
  args: {
    jobId: v.id("searchJobs"),
    attempt: v.number(),
    outcome: v.union(
      v.literal("indexed"),
      v.literal("removed"),
      v.literal("failed"),
    ),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get("searchJobs", args.jobId);
    // Ignore a report that arrives after the run was given up on.
    if (job?.status !== "running" || job.attempts !== args.attempt) return;
    await ctx.db.patch("searchJobs", args.jobId, {
      status: args.outcome === "failed" ? "blocked" : "done",
    });
    if (args.outcome !== "failed") {
      // Each run sends the current note, so it settles earlier failures too.
      const settled = await ctx.db
        .query("searchJobs")
        .withIndex("by_memory_status", (q) =>
          q.eq("memoryId", job.memoryId).eq("status", "blocked"),
        )
        .take(100);
      for (const earlier of settled)
        await ctx.db.patch("searchJobs", earlier._id, { status: "done" });
    }
    if (args.outcome === "removed") {
      const tracked = await ctx.db
        .query("searchDocs")
        .withIndex("by_memory", (q) => q.eq("memoryId", job.memoryId))
        .take(100);
      for (const doc of tracked) await ctx.db.delete("searchDocs", doc._id);
    }
    await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
      workspaceId: job.workspaceId,
    });
  },
});
export const retry = mutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireOwner(ctx, workspaceId);
    const blocked = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "blocked"),
      )
      .take(100);
    for (const job of blocked)
      await ctx.db.patch("searchJobs", job._id, { status: "queued" });
    const running = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", "running"),
      )
      .first();
    if (running && Date.now() - (running.startedAt ?? 0) > RUN_LIMIT_MS)
      await ctx.db.patch("searchJobs", running._id, { status: "queued" });
    await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
      workspaceId,
    });
  },
});
