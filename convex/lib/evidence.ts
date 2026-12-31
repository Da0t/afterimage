import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { deleteAsset, keepAsset } from "../assets";
import { MAX_PHOTOS_PER_MEMORY, MAX_SCENES_PER_ROOM } from "./files";
import { nameOf } from "./people";

/** What a file stands behind: a memory, or a correction someone suggested. */
export type Backed =
  { memoryId: Id<"memories"> } | { correctionId: Id<"corrections"> };

export async function evidenceFor(ctx: QueryCtx, backed: Backed) {
  const rows = ctx.db.query("evidence");
  return await (
    "memoryId" in backed
      ? rows.withIndex("by_memory", (q) => q.eq("memoryId", backed.memoryId))
      : rows.withIndex("by_correction", (q) =>
          q.eq("correctionId", backed.correctionId),
        )
  ).take(MAX_PHOTOS_PER_MEMORY + 1);
}

/** Puts uploaded photos behind something. Call after the access check. */
export async function attachPhotos(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  backed: Backed,
  assetIds: Id<"assets">[],
  addedBy: string,
) {
  const already = await evidenceFor(ctx, backed);
  const fresh = [...new Set(assetIds)].filter(
    (id) => !already.some(({ assetId }) => assetId === id),
  );
  if (already.length + fresh.length > MAX_PHOTOS_PER_MEMORY)
    throw new ConvexError(
      `A memory can hold ${MAX_PHOTOS_PER_MEMORY} photos. Choose fewer.`,
    );
  for (const assetId of fresh) {
    await keepAsset(ctx, workspaceId, assetId, "photo");
    await ctx.db.insert("evidence", {
      workspaceId,
      assetId,
      ...backed,
      addedBy,
    });
  }
  return fresh.length;
}

/** Takes away everything behind something that is being deleted. */
export async function detachAll(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  backed: Backed,
) {
  const rows = await evidenceFor(ctx, backed);
  for (const row of rows) await ctx.db.delete("evidence", row._id);
  await releasePhotos(
    ctx,
    workspaceId,
    rows.map(({ assetId }) => assetId),
  );
}

/**
 * Deletes the photos that nothing uses any more. Call it after removing the
 * records that used them. One photo can stand behind several memories and
 * scenes. Anything else that starts using photos must be checked here too.
 */
export async function releasePhotos(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  assetIds: Id<"assets">[],
) {
  if (!assetIds.length) return;
  const inScenes = new Set<Id<"assets">>();
  const versions = await ctx.db
    .query("worldVersions")
    .withIndex("by_workspace_world", (q) => q.eq("workspaceId", workspaceId))
    .take(MAX_SCENES_PER_ROOM + 1);
  for (const { sceneAssetId } of versions) {
    const scene = sceneAssetId && (await ctx.db.get("assets", sceneAssetId));
    for (const id of (scene && scene.parentAssetIds) || []) inScenes.add(id);
  }
  for (const id of new Set(assetIds)) {
    const used =
      inScenes.has(id) ||
      (await ctx.db
        .query("evidence")
        .withIndex("by_asset", (q) => q.eq("assetId", id))
        .first());
    if (!used) await deleteAsset(ctx, id);
  }
}

/** The photos behind something, as shown to members. Never holds a storage ID. */
export async function photosFor(ctx: QueryCtx, backed: Backed) {
  const shown = await Promise.all(
    (await evidenceFor(ctx, backed)).map(async (row: Doc<"evidence">) => {
      const asset = await ctx.db.get("assets", row.assetId);
      return (
        asset && {
          evidenceId: row._id,
          assetId: asset._id,
          name: asset.name,
          sha256: asset.sha256,
          takenOn: asset.captureDate ?? null,
          addedBy: await nameOf(ctx, row.addedBy),
          addedAt: row._creationTime,
        }
      );
    }),
  );
  return shown.filter((photo) => photo !== null);
}
