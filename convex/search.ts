import {
  query,
  mutation,
  internalQuery,
  internalMutation,
} from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v, ConvexError, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import { requireMember, requireOwner } from "./lib/access";
import { MAX_SCENES_PER_ROOM } from "./lib/files";
import { MOST_HITS, queueSearch } from "./searchQueue";

/** Longer than a run can take: at most two provider calls of 15 seconds each. */
const RUN_LIMIT_MS = 3 * 60 * 1000;
/** Pauses before asking again whether the provider is done with a note. */
const WAITS_MS = [2, 5, 15, 30, 60, 120, 300, 600].map((s) => s * 1000);
/**
 * Once a room is deleted nobody is left to press "Try again", so removing its
 * copies is tried for about two weeks more, whatever went wrong.
 */
const WAITS_AFTER_DELETION_MS = [
  ...WAITS_MS,
  ...[1, 6, 24, 72, 240].map((hours) => hours * 60 * 60 * 1000),
];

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
    const unfinished = await Promise.all(
      (["queued", "running", "waiting"] as const).map((status) =>
        ctx.db
          .query("searchJobs")
          .withIndex("by_workspace_status", (q) =>
            q.eq("workspaceId", workspaceId).eq("status", status),
          )
          .first(),
      ),
    );
    return {
      enabled: !!workspace?.searchEnabled,
      owner: membership.role === "owner",
      blocked: !!blocked,
      pending: unfinished.some(Boolean),
    };
  },
});
/** Turning it on sends every scene's memories. Turning it off removes them. */
export const setEnabled = mutation({
  args: { workspaceId: v.id("workspaces"), enabled: v.boolean() },
  handler: async (ctx, { workspaceId, enabled }) => {
    await requireOwner(ctx, workspaceId);
    await ctx.db.patch("workspaces", workspaceId, { searchEnabled: enabled });
    if (!enabled) {
      await ctx.scheduler.runAfter(0, internal.search.clear, {
        workspaceId,
        cursor: null,
      });
      return;
    }
    // One scene at a time, so a large room stays within the limits of a mutation.
    for (const { _id } of await versionsOf(ctx, workspaceId))
      await ctx.scheduler.runAfter(0, internal.search.fill, {
        workspaceId,
        versionId: _id,
      });
  },
});
export const fill = internalMutation({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, { workspaceId, versionId }) => {
    for (const note of await listed(ctx, workspaceId, versionId))
      await queueSearch(ctx, workspaceId, note._id);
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
/** Rejects people outside the room, and rooms where search by meaning is off. */
async function requireSearch(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  await requireMember(ctx, workspaceId);
  const workspace = await ctx.db.get("workspaces", workspaceId);
  if (!workspace?.searchEnabled) throw new ConvexError("Search is not enabled");
}
export const allowed = internalQuery({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => requireSearch(ctx, workspaceId),
});

/** The memories a scene lists, newest first. Only these can be opened. */
const listed = (
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  versionId: Id<"worldVersions">,
) =>
  ctx.db
    .query("memories")
    .withIndex("by_workspace_version", (q) =>
      q.eq("workspaceId", workspaceId).eq("versionId", versionId),
    )
    .order("desc")
    .take(100);
const versionsOf = (ctx: QueryCtx, workspaceId: Id<"workspaces">) =>
  ctx.db
    .query("worldVersions")
    .withIndex("by_workspace_world", (q) => q.eq("workspaceId", workspaceId))
    .take(MAX_SCENES_PER_ROOM);

/** What it takes to show a memory in a list and go to it. */
const placeOf = (note: Doc<"memories">) => ({
  _id: note._id,
  versionId: note.versionId,
  text: note.text,
  memoryDate: note.memoryDate,
  camera: note.camera,
  target: note.target,
});

export type Found = ReturnType<typeof placeOf> & {
  revision: number;
  score: number;
};

/** The memories of every scene in the room, for finding words. */
export const notes = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireMember(ctx, workspaceId);
    const scenes = await Promise.all(
      (await versionsOf(ctx, workspaceId)).map(({ _id }) =>
        listed(ctx, workspaceId, _id),
      ),
    );
    return scenes.flat().map(placeOf);
  },
});

const hit = v.object({
  /** Comes from the provider, so it is not trusted to be a real ID. */
  memoryId: v.string(),
  revision: v.number(),
  /** How close in meaning, from 0 to 1. */
  score: v.number(),
});
/** Leaves out hits on notes that were corrected, deleted or are not in this room. */
async function currentHits(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  hits: Infer<typeof hit>[],
) {
  const scenes = new Map<Id<"worldVersions">, Doc<"memories">[]>();
  const current: Found[] = [];
  for (const { memoryId, revision, score } of hits.slice(0, MOST_HITS)) {
    const id = ctx.db.normalizeId("memories", memoryId);
    const note = id && (await ctx.db.get("memories", id));
    if (note?.workspaceId !== workspaceId || (note.revision ?? 0) !== revision)
      continue;
    const { versionId } = note;
    if (!scenes.has(versionId))
      scenes.set(versionId, await listed(ctx, workspaceId, versionId));
    if (scenes.get(versionId)!.some(({ _id }) => _id === note._id))
      current.push({ ...placeOf(note), revision, score });
  }
  return current;
}
export const check = internalQuery({
  args: { workspaceId: v.id("workspaces"), hits: v.array(hit) },
  handler: async (ctx, { workspaceId, hits }) => {
    await requireSearch(ctx, workspaceId);
    return await currentHits(ctx, workspaceId, hits);
  },
});
/** Search results, kept up to date while they are on screen. */
export const found = query({
  args: { workspaceId: v.id("workspaces"), hits: v.array(hit) },
  handler: async (ctx, { workspaceId, hits }) => {
    await requireMember(ctx, workspaceId);
    return await currentHits(ctx, workspaceId, hits);
  },
});

const trackedCopy = (ctx: QueryCtx, memoryId: Id<"memories">) =>
  ctx.db
    .query("searchDocs")
    .withIndex("by_memory", (q) => q.eq("memoryId", memoryId))
    .first();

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
    const tracked = await trackedCopy(ctx, job.memoryId);
    // Recorded before the provider is called, so a copy is never untracked.
    if (note && !tracked)
      await ctx.db.insert("searchDocs", {
        workspaceId,
        memoryId: job.memoryId,
      });
    return {
      jobId: job._id,
      attempt,
      memoryId: job.memoryId,
      note,
      /** The provider already has this wording and may still be reading it. */
      sent: !!note && tracked?.sentRevision === (note.revision ?? 0),
    };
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
      // The provider is still reading this note, or an older wording of it.
      v.literal("waiting"),
      v.literal("failed"),
    ),
    /** The revision that was just handed over. */
    sentRevision: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const job = await ctx.db.get("searchJobs", args.jobId);
    // Ignore a report that arrives after the run was given up on.
    if (job?.status !== "running" || job.attempts !== args.attempt) return;
    const waits = job.waits ?? 0;
    const roomDeleted = !(await ctx.db.get("workspaces", job.workspaceId));
    const unsettled =
      args.outcome === "waiting" || (roomDeleted && args.outcome === "failed");
    const pause = unsettled
      ? (roomDeleted ? WAITS_AFTER_DELETION_MS : WAITS_MS)[waits]
      : undefined;
    const failed =
      pause === undefined &&
      (args.outcome === "failed" || args.outcome === "waiting");
    // A deleted room keeps no jobs, apart from copies still to be removed.
    if (roomDeleted && !failed && !pause)
      await ctx.db.delete("searchJobs", args.jobId);
    else
      await ctx.db.patch("searchJobs", args.jobId, {
        status: failed ? "blocked" : pause ? "waiting" : "done",
        waits: waits + 1,
      });
    const copy = await trackedCopy(ctx, job.memoryId);
    // After a failure the note is sent again from the start.
    if (copy && (args.sentRevision !== undefined || args.outcome === "failed"))
      await ctx.db.patch("searchDocs", copy._id, {
        sentRevision: args.sentRevision,
      });
    if (pause)
      await ctx.scheduler.runAfter(pause, internal.search.wake, {
        jobId: args.jobId,
      });
    if (args.outcome === "indexed" || args.outcome === "removed") {
      // Each run sends the current note, so it settles earlier failures too.
      const settled = await ctx.db
        .query("searchJobs")
        .withIndex("by_memory_status", (q) =>
          q.eq("memoryId", job.memoryId).eq("status", "blocked"),
        )
        .take(100);
      for (const earlier of settled)
        if (roomDeleted) await ctx.db.delete("searchJobs", earlier._id);
        else await ctx.db.patch("searchJobs", earlier._id, { status: "done" });
    }
    if (copy && args.outcome === "removed")
      await ctx.db.delete("searchDocs", copy._id);
    await ctx.scheduler.runAfter(0, internal.searchProvider.sync, {
      workspaceId: job.workspaceId,
    });
  },
});
export const wake = internalMutation({
  args: { jobId: v.id("searchJobs") },
  handler: async (ctx, { jobId }) => {
    const job = await ctx.db.get("searchJobs", jobId);
    if (job?.status !== "waiting") return;
    await ctx.db.patch("searchJobs", jobId, { status: "queued" });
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
      await ctx.db.patch("searchJobs", job._id, { status: "queued", waits: 0 });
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
