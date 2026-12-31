import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import {
  requireAuthorOrOwner,
  requireEditor,
  requireMember,
} from "./lib/access";
import { record } from "./lib/activity";
import { attachPhotos, detachAll, evidenceFor } from "./lib/evidence";
import { MAX_PHOTOS_PER_MEMORY } from "./lib/files";
import { nameOf } from "./lib/people";
import { MAX_SUGGESTIONS, checkWords, reword } from "./memories";

const CHANGED = "This memory changed. Read it again first.";

/**
 * Changes suggested by someone other than the author. The memory keeps its
 * words until its author or the owner of the room accepts.
 */
async function find(ctx: QueryCtx, correctionId: Id<"corrections">) {
  const correction = await ctx.db.get("corrections", correctionId);
  const note =
    correction && (await ctx.db.get("memories", correction.memoryId));
  if (!note) throw new ConvexError("This suggestion is no longer here.");
  return { correction, note };
}

export const suggest = mutation({
  args: {
    memoryId: v.id("memories"),
    text: v.string(),
    memoryDate: v.string(),
    photoAssetIds: v.array(v.id("assets")),
    expectedRevision: v.number(),
  },
  handler: async (ctx, args): Promise<Id<"corrections">> => {
    const note = await ctx.db.get("memories", args.memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user } = await requireEditor(ctx, note.workspaceId);
    if (note.author === user.subject)
      throw new ConvexError("You wrote this one, so you can correct it.");
    if ((note.revision ?? 0) !== args.expectedRevision)
      throw new ConvexError(CHANGED);
    const words = checkWords(args);
    if (
      words.text === note.text &&
      words.memoryDate === note.memoryDate &&
      !args.photoAssetIds.length
    )
      throw new ConvexError("Change the words or the date, or add a photo.");
    const earlier = await ctx.db
      .query("corrections")
      .withIndex("by_memory", (q) => q.eq("memoryId", note._id))
      .take(MAX_SUGGESTIONS);
    if (
      earlier.some(
        ({ proposedBy, decision }) =>
          proposedBy === user.subject && decision === "pending",
      )
    )
      throw new ConvexError(
        "Your last suggestion is still waiting. Take it back to make another.",
      );
    if (earlier.length >= MAX_SUGGESTIONS)
      throw new ConvexError("This memory has too many suggestions.");
    const correctionId = await ctx.db.insert("corrections", {
      workspaceId: note.workspaceId,
      memoryId: note._id,
      baseRevision: note.revision ?? 0,
      ...words,
      proposedBy: user.subject,
      decision: "pending",
    });
    await attachPhotos(
      ctx,
      note.workspaceId,
      { correctionId },
      args.photoAssetIds,
      user.subject,
    );
    await record(ctx, user.subject, "correction suggested", note, note.author);
    return correctionId;
  },
});

/** Deletes a suggestion of one's own, unless it became part of the memory. */
export const takeBack = mutation({
  args: { correctionId: v.id("corrections") },
  handler: async (ctx, { correctionId }) => {
    const { correction, note } = await find(ctx, correctionId);
    const { user } = await requireEditor(ctx, note.workspaceId);
    if (correction.proposedBy !== user.subject)
      throw new ConvexError("Editing permission required");
    if (correction.decision === "accepted")
      throw new ConvexError("This suggestion was already accepted.");
    await detachAll(ctx, note.workspaceId, { correctionId });
    await ctx.db.delete("corrections", correctionId);
    if (correction.decision === "pending")
      await record(
        ctx,
        user.subject,
        "correction taken back",
        note,
        note.author,
      );
  },
});

/** Photos of an accepted suggestion now stand behind the memory itself. */
async function movePhotos(
  ctx: MutationCtx,
  correctionId: Id<"corrections">,
  memoryId: Id<"memories">,
) {
  const already = await evidenceFor(ctx, { memoryId });
  const moving = await evidenceFor(ctx, { correctionId });
  let total = already.length;
  for (const row of moving) {
    if (already.some(({ assetId }) => assetId === row.assetId)) {
      await ctx.db.delete("evidence", row._id);
      continue;
    }
    if (++total > MAX_PHOTOS_PER_MEMORY)
      throw new ConvexError(
        `A memory can hold ${MAX_PHOTOS_PER_MEMORY} photos. Remove one first.`,
      );
    await ctx.db.patch("evidence", row._id, {
      memoryId,
      correctionId: undefined,
    });
  }
}

/** The author or the owner decides. A declined suggestion keeps its words. */
export const review = mutation({
  args: {
    correctionId: v.id("corrections"),
    accept: v.boolean(),
    /** The memory as the reviewer saw it, which may be newer than the suggestion. */
    expectedRevision: v.number(),
  },
  handler: async (ctx, { correctionId, accept, expectedRevision }) => {
    const { correction, note } = await find(ctx, correctionId);
    const { user } = await requireAuthorOrOwner(ctx, note);
    if (correction.decision !== "pending")
      throw new ConvexError("Someone already answered this suggestion.");
    if (accept) {
      if ((note.revision ?? 0) !== expectedRevision)
        throw new ConvexError(CHANGED);
      await movePhotos(ctx, correctionId, note._id);
      const { text, memoryDate, proposedBy } = correction;
      if (text !== note.text || memoryDate !== note.memoryDate)
        await reword(ctx, note, { text, memoryDate }, proposedBy, user.subject);
    }
    await ctx.db.patch("corrections", correctionId, {
      decision: accept ? "accepted" : "declined",
      reviewedBy: user.subject,
      reviewedAt: Date.now(),
    });
    await record(
      ctx,
      user.subject,
      accept ? "correction accepted" : "correction declined",
      note,
      correction.proposedBy,
    );
  },
});

/** Suggestions this person can answer, in every scene of the room. Oldest first. */
export const waiting = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { user, membership } = await requireMember(ctx, workspaceId);
    if (membership.role === "viewer") return [];
    const pending = await ctx.db
      .query("corrections")
      .withIndex("by_workspace_decision", (q) =>
        q.eq("workspaceId", workspaceId).eq("decision", "pending"),
      )
      .take(100);
    const found = [];
    for (const { _id: correctionId, memoryId, proposedBy } of pending) {
      const note = await ctx.db.get("memories", memoryId);
      if (note && (membership.role === "owner" || note.author === user.subject))
        found.push({
          correctionId,
          proposedBy: await nameOf(ctx, proposedBy),
          // Enough to go there.
          memory: {
            _id: memoryId,
            versionId: note.versionId,
            camera: note.camera,
            target: note.target,
          },
        });
    }
    return found;
  },
});
