import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import {
  requireAuthor,
  requireAuthorOrOwner,
  requireMember,
} from "./lib/access";
import { record } from "./lib/activity";
import { attachPhotos, releasePhotos } from "./lib/evidence";

/**
 * The original photos behind memories. Anyone else who has one adds it to a
 * suggested correction, so the author sees it before it stands by their words.
 */
export const addPhotos = mutation({
  args: { memoryId: v.id("memories"), photoAssetIds: v.array(v.id("assets")) },
  handler: async (ctx, { memoryId, photoAssetIds }) => {
    const note = await ctx.db.get("memories", memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user } = await requireAuthor(ctx, note);
    const added = await attachPhotos(
      ctx,
      note.workspaceId,
      { memoryId },
      photoAssetIds,
      user.subject,
    );
    if (added) await record(ctx, user.subject, "photo added", note);
  },
});

/** The owner can do this too, because photos fill the room. */
export const removePhoto = mutation({
  args: { evidenceId: v.id("evidence") },
  handler: async (ctx, { evidenceId }) => {
    const row = await ctx.db.get("evidence", evidenceId);
    const note = row?.memoryId && (await ctx.db.get("memories", row.memoryId));
    if (!row || !note) throw new ConvexError("This photo is no longer here.");
    const { user } = await requireAuthorOrOwner(ctx, note);
    await ctx.db.delete("evidence", evidenceId);
    await releasePhotos(ctx, note.workspaceId, [row.assetId]);
    await record(ctx, user.subject, "photo removed", note, note.author);
  },
});

/** Every file in use here, so a browser knows which of its copies to keep. */
export const files = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireMember(ctx, workspaceId);
    const rows = await ctx.db
      .query("evidence")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .take(2000);
    return [...new Set(rows.map(({ assetId }) => assetId))];
  },
});
