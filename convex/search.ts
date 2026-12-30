import {
  query,
  mutation,
  internalQuery,
  internalMutation,
} from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id, Doc } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { internal } from "./_generated/api";
import { queueSearch } from "./searchQueue";
async function access(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new ConvexError("Sign in required");
  const member = await ctx.db
    .query("memberships")
    .withIndex("by_workspace_subject", (q) =>
      q.eq("workspaceId", workspaceId).eq("subject", user.subject),
    )
    .unique();
  if (!member) throw new ConvexError("Room unavailable");
  return member;
}
export const state = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const member = await access(ctx, workspaceId);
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
      owner: member.role === "owner",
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
    const member = await access(ctx, args.workspaceId);
    if (member.role !== "owner")
      throw new ConvexError("Owner permission required");
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (version?.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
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
    await access(ctx, args.workspaceId);
    const workspace = await ctx.db.get("workspaces", args.workspaceId);
    if (!workspace?.searchEnabled)
      throw new ConvexError("Search is not enabled");
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (version?.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
    return await ctx.db
      .query("memories")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
      )
      .order("desc")
      .take(100);
  },
});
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
    await ctx.db.patch("searchJobs", job._id, {
      status: "running",
      startedAt: Date.now(),
    });
    const tracked = await ctx.db
      .query("searchDocs")
      .withIndex("by_memory", (q) => q.eq("memoryId", job.memoryId))
      .first();
    if (!tracked)
      await ctx.db.insert("searchDocs", {
        workspaceId,
        memoryId: job.memoryId,
      });
    const workspace = await ctx.db.get("workspaces", workspaceId);
    const note = await ctx.db.get("memories", job.memoryId);
    return {
      jobId: job._id,
      memoryId: job.memoryId,
      note:
        workspace?.searchEnabled && note?.workspaceId === workspaceId
          ? note
          : null,
    };
  },
});
export const finish = internalMutation({
  args: { jobId: v.id("searchJobs"), ok: v.boolean() },
  handler: async (ctx, args) => {
    const job = await ctx.db.get("searchJobs", args.jobId);
    if (!job) return;
    await ctx.db.patch("searchJobs", args.jobId, {
      status: args.ok ? "done" : "blocked",
    });
    if (args.ok)
      await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
        workspaceId: job.workspaceId,
      });
  },
});
export const retry = mutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const member = await access(ctx, workspaceId);
    if (member.role !== "owner")
      throw new ConvexError("Owner permission required");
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
    if (running && Date.now() - (running.startedAt ?? 0) > 180000)
      await ctx.db.patch("searchJobs", running._id, { status: "queued" });
    await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
      workspaceId,
    });
  },
});
