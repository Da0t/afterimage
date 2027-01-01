import { internalMutation, query } from "./_generated/server";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import type { Doc, Id, TableNames } from "./_generated/dataModel";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { requireMember, requireVersion } from "./lib/access";
import { deleteAsset } from "./assets";
import { MAX_SCENES_PER_ROOM } from "./lib/files";
import { MAX_MEMBERS } from "./lib/people";
import { deleteMemory } from "./memories";

/**
 * Deleting a scene or a whole room with everything people put in it.
 *
 * The mutation that someone calls takes the scene or the room away at once, so
 * nobody can open it or add to it. What was inside is then erased here, a part
 * at a time, because a full room is more than one mutation may touch.
 *
 * A new table that belongs to a room must be added to `tables`. The types
 * refuse to build without it.
 */
const ROWS_AT_ONCE = 50;
/** Each one can have a hundred suggestions with photos behind them. */
const MEMORIES_AT_ONCE = 5;

/** The most of anything that is counted before someone deletes it. */
const COUNTED = 100;

/** What would be lost with a scene, or with the room when none is given. */
export const contents = query({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.optional(v.id("worldVersions")),
  },
  handler: async (ctx, { workspaceId, versionId }) => {
    const { user } = await requireMember(ctx, workspaceId);
    if (versionId) await requireVersion(ctx, workspaceId, versionId);
    const memories = await inside(ctx, "memories", workspaceId, versionId);
    const recordings = await inside(ctx, "recordings", workspaceId, versionId);
    const messages = await inside(ctx, "contributions", workspaceId, versionId);
    const scenes = await ctx.db
      .query("worldVersions")
      .withIndex("by_workspace_world", (q) => q.eq("workspaceId", workspaceId))
      .take(MAX_SCENES_PER_ROOM);
    const members = await ctx.db
      .query("memberships")
      .withIndex("by_workspace_subject", (q) =>
        q.eq("workspaceId", workspaceId),
      )
      .take(MAX_MEMBERS);
    return {
      scenes: scenes.length,
      memories: memories.length,
      /** How many of those memories someone else wrote. */
      byOthers: memories.filter(({ author }) => author !== user.subject).length,
      recordings: recordings.length,
      /** Texts that nobody has made into a memory. */
      messages: messages.filter(({ status }) => status === "pending").length,
      otherPeople: members.length - 1,
      /** Any number that reaches this may be higher. */
      most: COUNTED,
    };
  },
});

async function inside<
  Table extends "memories" | "recordings" | "contributions",
>(
  ctx: QueryCtx,
  table: Table,
  workspaceId: Id<"workspaces">,
  versionId?: Id<"worldVersions">,
  most = COUNTED,
) {
  const rows = await ctx.db
    .query(table as "memories")
    .withIndex("by_workspace_version", (q) => {
      const room = q.eq("workspaceId", workspaceId);
      return versionId ? room.eq("versionId", versionId) : room;
    })
    .take(most);
  return rows as unknown as Doc<Table>[];
}

/** Whether anyone put something in this scene that would be lost with it. */
export async function holdsAnything(
  ctx: QueryCtx,
  { workspaceId, _id }: Doc<"worldVersions">,
) {
  for (const table of ["memories", "recordings", "contributions"] as const)
    if ((await inside(ctx, table, workspaceId, _id, 1)).length) return true;
  return false;
}

/** Deletes a recording, its file and the copy the transcriber may have. */
async function deleteRecording(ctx: MutationCtx, recording: Doc<"recordings">) {
  await ctx.storage.delete(recording.storageId);
  await ctx.db.delete("recordings", recording._id);
  if (recording.providerId)
    await ctx.scheduler.runAfter(0, internal.voiceProvider.forget, {
      providerId: recording.providerId,
    });
}

/** Erases what was in a scene that is already gone. */
export const scene = internalMutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    /** Who removed the scene, for the record of changes. */
    actor: v.string(),
  },
  handler: async (ctx, args) => {
    const { workspaceId, versionId, actor } = args;
    // When the whole room went too, erasing the room covers this.
    if (!(await ctx.db.get("workspaces", workspaceId))) return;
    const again = () =>
      ctx.scheduler.runAfter(0, internal.erase.scene, args);

    const memories = await inside(
      ctx,
      "memories",
      workspaceId,
      versionId,
      MEMORIES_AT_ONCE,
    );
    for (const memory of memories) await deleteMemory(ctx, memory, actor);
    if (memories.length) return void (await again());

    const recordings = await inside(
      ctx,
      "recordings",
      workspaceId,
      versionId,
      ROWS_AT_ONCE,
    );
    for (const recording of recordings) await deleteRecording(ctx, recording);
    const messages = await inside(
      ctx,
      "contributions",
      workspaceId,
      versionId,
      ROWS_AT_ONCE,
    );
    for (const { _id } of messages) await ctx.db.delete("contributions", _id);
    const links = await ctx.db
      .query("shareLinks")
      .withIndex("by_version", (q) => q.eq("versionId", versionId))
      .take(ROWS_AT_ONCE);
    for (const { _id } of links) await ctx.db.delete("shareLinks", _id);
    // Phones that sent messages to this scene have to be connected again.
    const pairs = await ctx.db
      .query("photonPairs")
      .withIndex("by_version", (q) => q.eq("versionId", versionId))
      .take(ROWS_AT_ONCE);
    for (const { _id } of pairs) await ctx.db.delete("photonPairs", _id);
    const codes = await ctx.db
      .query("photonCodes")
      .withIndex("by_version", (q) => q.eq("versionId", versionId))
      .take(ROWS_AT_ONCE);
    for (const { _id } of codes) await ctx.db.delete("photonCodes", _id);
    if (
      [recordings, messages, links, pairs, codes].some(
        ({ length }) => length === ROWS_AT_ONCE,
      )
    )
      await again();
  },
});

type RoomTable = {
  [T in TableNames]: Doc<T> extends { workspaceId: Id<"workspaces"> }
    ? T
    : never;
}[TableNames];
type Rows = { take: (most: number) => Promise<{ _id: string }[]> };
/**
 * How to find what each table holds for a room, or null for the rows that have
 * to stay a little longer: search jobs that still run delete themselves and
 * their row in searchDocs once the provider removed its copy.
 */
const tables: Record<
  RoomTable,
  ((ctx: MutationCtx, id: Id<"workspaces">) => Rows) | null
> = {
  memories: (ctx, id) =>
    ctx.db
      .query("memories")
      .withIndex("by_workspace_version", (q) => q.eq("workspaceId", id)),
  recordings: (ctx, id) =>
    ctx.db
      .query("recordings")
      .withIndex("by_workspace_version", (q) => q.eq("workspaceId", id)),
  contributions: (ctx, id) =>
    ctx.db
      .query("contributions")
      .withIndex("by_workspace_version", (q) => q.eq("workspaceId", id)),
  assets: (ctx, id) =>
    ctx.db
      .query("assets")
      .withIndex("by_workspace_kind", (q) => q.eq("workspaceId", id)),
  evidence: (ctx, id) =>
    ctx.db
      .query("evidence")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  corrections: (ctx, id) =>
    ctx.db
      .query("corrections")
      .withIndex("by_workspace_decision", (q) => q.eq("workspaceId", id)),
  hotspots: (ctx, id) =>
    ctx.db
      .query("hotspots")
      .withIndex("by_workspace_version", (q) => q.eq("workspaceId", id)),
  activity: (ctx, id) =>
    ctx.db
      .query("activity")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  generationJobs: (ctx, id) =>
    ctx.db
      .query("generationJobs")
      .withIndex("by_workspace_kind", (q) => q.eq("workspaceId", id)),
  worldVersions: (ctx, id) =>
    ctx.db
      .query("worldVersions")
      .withIndex("by_workspace_world", (q) => q.eq("workspaceId", id)),
  worlds: (ctx, id) =>
    ctx.db
      .query("worlds")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  memberships: (ctx, id) =>
    ctx.db
      .query("memberships")
      .withIndex("by_workspace_subject", (q) => q.eq("workspaceId", id)),
  invitations: (ctx, id) =>
    ctx.db
      .query("invitations")
      .withIndex("by_workspace_state", (q) => q.eq("workspaceId", id)),
  shareLinks: (ctx, id) =>
    ctx.db
      .query("shareLinks")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  photonPairs: (ctx, id) =>
    ctx.db
      .query("photonPairs")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  photonCodes: (ctx, id) =>
    ctx.db
      .query("photonCodes")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", id)),
  searchDocs: null,
  searchJobs: null,
};

/** Erases some rows of a table with their files, and says how many. */
async function eraseRows(
  ctx: MutationCtx,
  table: RoomTable,
  workspaceId: Id<"workspaces">,
  most: number,
) {
  const rows = (await tables[table]?.(ctx, workspaceId).take(most)) ?? [];
  for (const row of rows)
    if (table === "recordings")
      await deleteRecording(ctx, row as Doc<"recordings">);
    else if (table === "assets")
      await deleteAsset(ctx, row._id as Id<"assets">);
    else await ctx.db.delete(table, row._id as Id<typeof table>);
  return rows.length;
}

/** The search jobs of a deleted room that have nothing left to do. */
async function eraseFinishedJobs(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  most: number,
) {
  let erased = 0;
  for (const status of ["done", "blocked"] as const) {
    const jobs = await ctx.db
      .query("searchJobs")
      .withIndex("by_workspace_status", (q) =>
        q.eq("workspaceId", workspaceId).eq("status", status),
      )
      .take(most - erased);
    for (const { _id } of jobs) await ctx.db.delete("searchJobs", _id);
    erased += jobs.length;
    if (erased === most) break;
  }
  return erased;
}

/** Takes a room away from everyone at once, and starts erasing it. */
export async function closeRoom(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
) {
  await ctx.db.delete("workspaces", workspaceId);
  // Access rests on these. Without the scenes, read-only links and messages
  // from connected phones are refused too.
  for (const table of ["memberships", "worldVersions", "worlds"] as const)
    await eraseRows(ctx, table, workspaceId, MAX_MEMBERS);
  await ctx.scheduler.runAfter(0, internal.search.clear, {
    workspaceId,
    cursor: null,
  });
  await ctx.scheduler.runAfter(0, internal.erase.room, { workspaceId });
}

/** Erases what was in a room that is already gone. */
export const room = internalMutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const again = () =>
      ctx.scheduler.runAfter(0, internal.erase.room, { workspaceId });
    let left = ROWS_AT_ONCE;
    for (const table of Object.keys(tables) as RoomTable[]) {
      left -= await eraseRows(ctx, table, workspaceId, left);
      if (left <= 0) return void (await again());
    }
    left -= await eraseFinishedJobs(ctx, workspaceId, left);
    if (left <= 0) await again();
  },
});
