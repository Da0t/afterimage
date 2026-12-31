import { mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import {
  requireAuthorOrOwner,
  requireEditor,
  requireMember,
  requireOwner,
} from "./lib/access";
import { captureProblem, checkCapture } from "./lib/capture";
import { captureFields } from "./lib/captureFields";
import { sha256 } from "./lib/files";
import { nameOf } from "./lib/people";

/**
 * Photo sets waiting for the owner's decision. The Mastra workflow in
 * src/mastra runs the check and pauses. What it needs to continue is the record
 * here, so a decision can come days later and from another server.
 *
 * Findings are worked out from the stored measurements each time, so nobody can
 * save a set together with a better verdict than it deserves.
 */
const MAX_REVIEWS = 20;
const UNAVAILABLE = "This photo check is no longer here.";

async function reviewsOf(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  return await ctx.db
    .query("generationJobs")
    .withIndex("by_workspace_kind", (q) =>
      q.eq("workspaceId", workspaceId).eq("kind", "capture-review"),
    )
    .order("desc")
    .take(MAX_REVIEWS);
}

/** For people who may add to the room. Photo names and dates can be private. */
async function find(ctx: QueryCtx, reviewId: Id<"generationJobs">) {
  const review = await ctx.db.get("generationJobs", reviewId);
  if (review?.kind !== "capture-review" || !review.capture)
    throw new ConvexError(UNAVAILABLE);
  await requireEditor(ctx, review.workspaceId);
  return { ...review, capture: review.capture };
}

/** Newest first. Empty for people who can only look. */
export const list = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { user, membership } = await requireMember(ctx, workspaceId);
    if (membership.role === "viewer") return [];
    const isOwner = membership.role === "owner";
    const reviews = await reviewsOf(ctx, workspaceId);
    return await Promise.all(
      reviews.map(async ({ _id, status, capture, requestedBy }) => ({
        _id,
        status,
        approximateDate: capture!.approximateDate,
        photoCount: capture!.photos.length,
        findings: checkCapture(capture!).findings,
        requestedBy: await nameOf(ctx, requestedBy),
        canDecide: isOwner && status === "awaiting-approval",
        canRemove: isOwner || requestedBy === user.subject,
      })),
    );
  },
});

/** What the workflow needs to continue. Only for the person who may decide. */
export const forDecision = query({
  args: { reviewId: v.id("generationJobs") },
  handler: async (ctx, { reviewId }) => {
    const review = await find(ctx, reviewId);
    await requireOwner(ctx, review.workspaceId);
    if (review.status !== "awaiting-approval")
      throw new ConvexError("This was already decided.");
    return review.capture;
  },
});

/** Keeps a checked set for the owner. The same set asked for twice is one request. */
export const request = mutation({
  args: { workspaceId: v.id("workspaces"), capture: captureFields },
  handler: async (ctx, { workspaceId, capture }) => {
    const { user } = await requireEditor(ctx, workspaceId);
    const problem = captureProblem(capture);
    if (problem) throw new ConvexError(problem);
    if (!checkCapture(capture).usable)
      throw new ConvexError("This set has too few different photos.");
    const inputFingerprint = await sha256(
      new TextEncoder().encode(
        JSON.stringify([
          capture.approximateDate.trim(),
          ...capture.photos.map((photo) => photo.sha256).sort(),
        ]),
      ),
    );
    const same = await ctx.db
      .query("generationJobs")
      .withIndex("by_workspace_fingerprint", (q) =>
        q
          .eq("workspaceId", workspaceId)
          .eq("inputFingerprint", inputFingerprint),
      )
      .first();
    if (same && same.status !== "cancelled") return same._id;
    // Asking again after a refusal starts over.
    if (same) await ctx.db.delete("generationJobs", same._id);
    if ((await reviewsOf(ctx, workspaceId)).length >= MAX_REVIEWS)
      throw new ConvexError(
        `A room keeps ${MAX_REVIEWS} photo checks. Remove one first.`,
      );
    return await ctx.db.insert("generationJobs", {
      workspaceId,
      kind: "capture-review",
      status: "awaiting-approval",
      inputFingerprint,
      inputAssetIds: [],
      attempts: 1,
      requestedBy: user.subject,
      capture: {
        ...capture,
        approximateDate: capture.approximateDate.trim(),
      },
    });
  },
});

export const decide = mutation({
  args: { reviewId: v.id("generationJobs"), approved: v.boolean() },
  handler: async (ctx, { reviewId, approved }) => {
    const review = await find(ctx, reviewId);
    const { user } = await requireOwner(ctx, review.workspaceId);
    if (review.status !== "awaiting-approval")
      throw new ConvexError("This was already decided.");
    await ctx.db.patch("generationJobs", reviewId, {
      status: approved ? "ready" : "cancelled",
      ...(approved && { approvedBy: user.subject, approvedAt: Date.now() }),
    });
  },
});

export const remove = mutation({
  args: { reviewId: v.id("generationJobs") },
  handler: async (ctx, { reviewId }) => {
    const review = await find(ctx, reviewId);
    await requireAuthorOrOwner(ctx, {
      workspaceId: review.workspaceId,
      author: review.requestedBy,
    });
    await ctx.db.delete("generationJobs", reviewId);
  },
});
