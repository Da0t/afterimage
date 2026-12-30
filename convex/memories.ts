import { queueSearch } from "./searchQueue";
import { mutation, query, type QueryCtx } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import type { Id } from "./_generated/dataModel";
async function member(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new ConvexError("Sign in required");
  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_workspace_subject", (q) =>
      q.eq("workspaceId", workspaceId).eq("subject", user.subject),
    )
    .unique();
  if (!membership) throw new ConvexError("Room unavailable");
  return { user, membership };
}
export const room = query({
  args: {},
  handler: async (ctx) => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) return null;
    const workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_owner", (q) => q.eq("ownerSubject", user.subject))
      .first();
    if (!workspace) return null;
    await member(ctx, workspace._id);
    const world = await ctx.db
      .query("worlds")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace._id))
      .first();
    if (!world) return null;
    const version = await ctx.db
      .query("worldVersions")
      .withIndex("by_workspace_world", (q) =>
        q.eq("workspaceId", workspace._id).eq("worldId", world._id),
      )
      .first();
    return version
      ? { workspaceId: workspace._id, versionId: version._id }
      : null;
  },
});
export const start = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) throw new ConvexError("Sign in required");
    let workspace = await ctx.db
      .query("workspaces")
      .withIndex("by_owner", (q) => q.eq("ownerSubject", user.subject))
      .first();
    if (!workspace) {
      const id = await ctx.db.insert("workspaces", {
        name: "My room study",
        ownerSubject: user.subject,
      });
      await ctx.db.insert("memberships", {
        workspaceId: id,
        subject: user.subject,
        role: "owner",
      });
      workspace = (await ctx.db.get("workspaces", id))!;
    }
    await member(ctx, workspace._id);
    let world = await ctx.db
      .query("worlds")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspace!._id))
      .first();
    if (!world) {
      const id = await ctx.db.insert("worlds", {
        workspaceId: workspace._id,
        title: "Synthetic room study",
      });
      world = (await ctx.db.get("worlds", id))!;
    }
    const existing = await ctx.db
      .query("worldVersions")
      .withIndex("by_workspace_world", (q) =>
        q.eq("workspaceId", workspace!._id).eq("worldId", world!._id),
      )
      .first();
    const versionId = existing
      ? existing._id
      : await ctx.db.insert("worldVersions", {
          workspaceId: workspace._id,
          worldId: world._id,
          eraLabel: "Undated synthetic study",
        });
    return { workspaceId: workspace._id, versionId };
  },
});
export const list = query({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args) => {
    await member(ctx, args.workspaceId);
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (!version || version.workspaceId !== args.workspaceId)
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
export const save = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    text: v.string(),
    memoryDate: v.string(),
    position: v.array(v.number()),
    camera: v.array(v.number()),
    target: v.array(v.number()),
  },
  handler: async (ctx, args) => {
    const { user, membership } = await member(ctx, args.workspaceId);
    if (membership.role === "viewer")
      throw new ConvexError("Editing permission required");
    const version = await ctx.db.get("worldVersions", args.versionId);
    if (!version || version.workspaceId !== args.workspaceId)
      throw new ConvexError("Room unavailable");
    const text = args.text.trim();
    if (!text || text.length > 2000 || args.memoryDate.length > 100)
      throw new ConvexError("Check the note and date lengths");
    for (const vector of [args.position, args.camera, args.target])
      if (
        vector.length !== 3 ||
        vector.some((n) => !Number.isFinite(n) || Math.abs(n) > 100)
      )
        throw new ConvexError("Invalid viewpoint");
    const memoryId = await ctx.db.insert("memories", {
      ...args,
      text,
      author: user.subject,
      evidenceType: "recollection",
    });
    await queueSearch(ctx, args.workspaceId, memoryId);
    return memoryId;
  },
});

export const correct = mutation({
  args: {
    memoryId: v.id("memories"),
    text: v.string(),
    memoryDate: v.string(),
    expectedRevision: v.number(),
  },
  handler: async (ctx, args) => {
    const note = await ctx.db.get("memories", args.memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user, membership } = await member(ctx, note.workspaceId);
    if (
      membership.role === "viewer" ||
      (note.author !== user.subject && membership.role !== "owner")
    )
      throw new ConvexError("Editing permission required");
    if ((note.revision ?? 0) !== args.expectedRevision)
      throw new ConvexError("This memory changed. Reload it before editing.");
    const text = args.text.trim(),
      memoryDate = args.memoryDate.trim() || "Unknown";
    if (!text || text.length > 2000 || memoryDate.length > 100)
      throw new ConvexError("Check the note and date lengths");
    const history = note.history ?? [];
    if (history.length >= 50) throw new ConvexError("Revision limit reached");
    await queueSearch(ctx, note.workspaceId, note._id);
    await ctx.db.patch("memories", note._id, {
      text,
      memoryDate,
      revision: (note.revision ?? 0) + 1,
      history: [
        ...history,
        {
          text: note.text,
          memoryDate: note.memoryDate,
          changedAt: Date.now(),
          changedBy: user.subject,
        },
      ],
    });
  },
});
export const remove = mutation({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const note = await ctx.db.get("memories", memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user, membership } = await member(ctx, note.workspaceId);
    if (
      membership.role === "viewer" ||
      (note.author !== user.subject && membership.role !== "owner")
    )
      throw new ConvexError("Editing permission required");
    await queueSearch(ctx, note.workspaceId, note._id);
    await ctx.db.delete("memories", memoryId);
  },
});
