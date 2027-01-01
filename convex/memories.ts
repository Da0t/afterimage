import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import {
  requireAuthor,
  requireAuthorOrOwner,
  requireEditor,
  requireMember,
  requireOwner,
  requireUser,
  requireVersion,
} from "./lib/access";
import { record } from "./lib/activity";
import { attachPhotos, detachAll, photosFor } from "./lib/evidence";
import { nameOf } from "./lib/people";
import { defaultMembership, firstWorld, openingVersion } from "./lib/rooms";
import { queueSearch } from "./searchQueue";

/** Most accounts of one moment, one from each person. */
const MAX_ACCOUNTS = 100;
/** Most suggestions one memory can get, with the accepted ones. */
export const MAX_SUGGESTIONS = 100;

export function checkWords(args: { text: string; memoryDate: string }) {
  const text = args.text.trim(),
    memoryDate = args.memoryDate.trim() || "Unknown";
  if (!text || text.length > 2000 || memoryDate.length > 100)
    throw new ConvexError("Check the note and date lengths");
  return { text, memoryDate };
}

/** Replaces the words of a memory and keeps the earlier ones. */
export async function reword(
  ctx: MutationCtx,
  note: Doc<"memories">,
  words: { text: string; memoryDate: string },
  changedBy: string,
  acceptedBy?: string,
) {
  const history = note.history ?? [];
  if (history.length >= 50) throw new ConvexError("Revision limit reached");
  await queueSearch(ctx, note.workspaceId, note._id);
  await ctx.db.patch("memories", note._id, {
    ...words,
    revision: (note.revision ?? 0) + 1,
    history: [
      ...history,
      {
        text: note.text,
        memoryDate: note.memoryDate,
        changedAt: Date.now(),
        changedBy,
        ...(acceptedBy && { acceptedBy }),
      },
    ],
  });
}

/** The first account of a moment, and what others remember about it. */
async function accountsOf(ctx: QueryCtx, note: Doc<"memories">) {
  const first = note.accountOfMemoryId
    ? await ctx.db.get("memories", note.accountOfMemoryId)
    : note;
  if (!first) return { first: note, others: [] };
  const others = await ctx.db
    .query("memories")
    .withIndex("by_first_account", (q) => q.eq("accountOfMemoryId", first._id))
    .take(MAX_ACCOUNTS);
  return { first, others };
}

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
    photoAssetIds: v.optional(v.array(v.id("assets"))),
  },
  handler: async (ctx, { photoAssetIds = [], ...args }) => {
    const { workspaceId, versionId } = args;
    const { user } = await requireEditor(ctx, workspaceId);
    await requireVersion(ctx, workspaceId, versionId);
    const words = checkWords(args);
    for (const vector of [args.position, args.camera, args.target])
      if (
        vector.length !== 3 ||
        vector.some((n) => !Number.isFinite(n) || Math.abs(n) > 100)
      )
        throw new ConvexError("Invalid viewpoint");
    return await add(ctx, user.subject, "added", photoAssetIds, {
      ...args,
      ...words,
    });
  },
});

/** Stores a new memory with its photos. Everything must be checked before. */
async function add(
  ctx: MutationCtx,
  author: string,
  action: "added" | "told differently",
  photoAssetIds: Id<"assets">[],
  memory: Omit<
    Doc<"memories">,
    "_id" | "_creationTime" | "author" | "evidenceType"
  >,
  about?: string,
) {
  const memoryId = await ctx.db.insert("memories", {
    ...memory,
    author,
    evidenceType: "recollection",
  });
  await attachPhotos(
    ctx,
    memory.workspaceId,
    { memoryId },
    photoAssetIds,
    author,
  );
  await queueSearch(ctx, memory.workspaceId, memoryId);
  await record(ctx, author, action, { ...memory, _id: memoryId }, about);
  return memoryId;
}

/**
 * Adds what someone else remembers about the same moment. It is a memory of its
 * own, on the same spot, so neither account can change the other.
 */
export const tellDifferently = mutation({
  args: {
    memoryId: v.id("memories"),
    text: v.string(),
    memoryDate: v.string(),
    photoAssetIds: v.array(v.id("assets")),
  },
  handler: async (ctx, args): Promise<Id<"memories">> => {
    const note = await ctx.db.get("memories", args.memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user } = await requireEditor(ctx, note.workspaceId);
    const words = checkWords(args);
    const { first, others } = await accountsOf(ctx, note);
    if ([first, ...others].some(({ author }) => author === user.subject))
      throw new ConvexError(
        "You already told this one. Correct your own words instead.",
      );
    if (others.length >= MAX_ACCOUNTS)
      throw new ConvexError("This moment has too many accounts.");
    const { workspaceId, versionId, position, camera, target } = first;
    return await add(
      ctx,
      user.subject,
      "told differently",
      args.photoAssetIds,
      {
        workspaceId,
        versionId,
        position,
        camera,
        target,
        ...words,
        accountOfMemoryId: first._id,
      },
      first.author,
    );
  },
});

/**
 * Where one memory comes from and how it changed. Null when it is gone or
 * belongs to another room, so an open page survives a deletion.
 */
export const detail = query({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const user = await requireUser(ctx);
    const note = await ctx.db.get("memories", memoryId);
    const membership =
      note &&
      (await ctx.db
        .query("memberships")
        .withIndex("by_workspace_subject", (q) =>
          q.eq("workspaceId", note.workspaceId).eq("subject", user.subject),
        )
        .unique());
    if (!note || !membership) return null;
    const names = new Map<string, Promise<string | null>>();
    const person = async (subject: string) => {
      if (!names.has(subject)) names.set(subject, nameOf(ctx, subject));
      return {
        name: await names.get(subject)!,
        you: subject === user.subject,
      };
    };

    // Each entry of the history holds the words that its own change replaced.
    const history = note.history ?? [];
    const wordings = await Promise.all(
      [...history, note].map(async ({ text, memoryDate }, i) => {
        const change = i > 0 ? history[i - 1] : null;
        return {
          text,
          memoryDate,
          by: await person(change?.changedBy ?? note.author),
          acceptedBy: change?.acceptedBy
            ? await person(change.acceptedBy)
            : null,
          at: change?.changedAt ?? note._creationTime,
        };
      }),
    );
    const suggestions = (
      await ctx.db
        .query("corrections")
        .withIndex("by_memory", (q) => q.eq("memoryId", memoryId))
        .take(MAX_SUGGESTIONS)
    ).filter(({ decision }) => decision !== "accepted");
    const message =
      note.sourceContributionId &&
      (await ctx.db.get("contributions", note.sourceContributionId));

    const canWrite = membership.role !== "viewer";
    const isAuthor = note.author === user.subject;
    const { first, others } = await accountsOf(ctx, note);
    return {
      memoryId,
      revision: note.revision ?? 0,
      evidenceType: note.evidenceType,
      writtenAt: note._creationTime,
      author: await person(note.author),
      /** Oldest first. The last one is how the memory reads now. */
      wordings,
      photos: await photosFor(ctx, { memoryId }),
      /** The message it was made from, exactly as it was sent. */
      message: message
        ? {
            text: message.originalText ?? message.text ?? "",
            sentAt: message.sentAt ?? null,
          }
        : null,
      suggestions: await Promise.all(
        suggestions.map(async (item) => ({
          _id: item._id,
          text: item.text,
          memoryDate: item.memoryDate,
          by: await person(item.proposedBy),
          at: item._creationTime,
          declinedBy:
            item.decision === "declined"
              ? await person(item.reviewedBy!)
              : null,
          /** The memory was reworded after this was suggested. */
          outdated: item.baseRevision !== (note.revision ?? 0),
          photos: await photosFor(ctx, { correctionId: item._id }),
        })),
      ),
      can: {
        correct: canWrite && isAuthor,
        suggest:
          canWrite &&
          !isAuthor &&
          !suggestions.some(
            ({ proposedBy, decision }) =>
              proposedBy === user.subject && decision === "pending",
          ),
        tellDifferently:
          canWrite &&
          ![first, ...others].some(({ author }) => author === user.subject),
        review: canWrite && (isAuthor || membership.role === "owner"),
        takeBack: canWrite,
      },
    };
  },
});

/** Rewords one's own memory. */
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
    const { user } = await requireAuthor(ctx, note);
    if ((note.revision ?? 0) !== args.expectedRevision)
      throw new ConvexError("This memory changed. Reload it before editing.");
    await reword(ctx, note, checkWords(args), user.subject);
    await record(ctx, user.subject, "corrected", note);
  },
});

/** Deletes a memory with its photos and suggestions. Other accounts stay. */
export const remove = mutation({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const note = await ctx.db.get("memories", memoryId);
    if (!note) throw new ConvexError("Memory unavailable");
    const { user } = await requireAuthorOrOwner(ctx, note);
    await deleteMemory(ctx, note, user.subject);
  },
});

/** Call after the access check. */
export async function deleteMemory(
  ctx: MutationCtx,
  note: Doc<"memories">,
  actor: string,
) {
  const memoryId = note._id;
  await queueSearch(ctx, note.workspaceId, memoryId);
  if (!note.accountOfMemoryId) {
    // The oldest account that is left becomes the first.
    const [next, ...rest] = (await accountsOf(ctx, note)).others;
    if (next)
      await ctx.db.patch("memories", next._id, {
        accountOfMemoryId: undefined,
      });
    for (const other of rest)
      await ctx.db.patch("memories", other._id, {
        accountOfMemoryId: next._id,
      });
  }
  const suggestions = await ctx.db
    .query("corrections")
    .withIndex("by_memory", (q) => q.eq("memoryId", memoryId))
    .take(MAX_SUGGESTIONS);
  for (const { _id } of suggestions) {
    await detachAll(ctx, note.workspaceId, { correctionId: _id });
    await ctx.db.delete("corrections", _id);
  }
  await detachAll(ctx, note.workspaceId, { memoryId });
  await ctx.db.delete("memories", memoryId);
  await record(ctx, actor, "deleted", note, note.author);
}
