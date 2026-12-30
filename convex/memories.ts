import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import {
  requireAuthorOrOwner,
  requireEditor,
  requireMember,
  requireOwner,
  requireUser,
  requireVersion,
} from "./lib/access";
import { nameOf } from "./lib/people";
import { defaultMembership, firstWorld, openingVersion } from "./lib/rooms";
import { queueSearch } from "./searchQueue";

/** Opens the chosen room, or the person's default room when none is given. */
export const room = query({
  args: { workspaceId: v.optional(v.id("workspaces")) },
  handler: async (ctx, args) => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) return null;
    const membership = args.workspaceId
      ? (await requireMember(ctx, args.workspaceId)).membership
      : await defaultMembership(ctx, user.subject);
    if (!membership) return null;
    const { workspaceId } = membership;
    const world = await firstWorld(ctx, workspaceId);
    const version = world && (await openingVersion(ctx, world));
    return version ? { workspaceId, versionId: version._id } : null;
  },
});
export const start = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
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
    await requireOwner(ctx, workspace._id);
    let world = await firstWorld(ctx, workspace._id);
    if (!world) {
      const id = await ctx.db.insert("worlds", {
        workspaceId: workspace._id,
        title: "Synthetic room study",
      });
      world = (await ctx.db.get("worlds", id))!;
    }
    const existing = await openingVersion(ctx, world);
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
    await requireMember(ctx, args.workspaceId);
    await requireVersion(ctx, args.workspaceId, args.versionId);
    const notes = await ctx.db
      .query("memories")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
      )
      .order("desc")
      .take(100);
    // People who left the room keep their name on what they wrote.
    const names = new Map<string, string | null>();
    for (const { author } of notes)
      if (!names.has(author)) names.set(author, await nameOf(ctx, author));
    return notes.map((note) => ({
      ...note,
      authorName: names.get(note.author) ?? null,
    }));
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
    const { user } = await requireEditor(ctx, args.workspaceId);
    await requireVersion(ctx, args.workspaceId, args.versionId);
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
    const { user } = await requireAuthorOrOwner(ctx, note);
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
    await requireAuthorOrOwner(ctx, note);
    await queueSearch(ctx, note.workspaceId, note._id);
    await ctx.db.delete("memories", memoryId);
  },
});
