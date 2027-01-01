import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import {
  requireAuthorOrOwner,
  requireEditor,
  requireMember,
  requireOwner,
  requireVersion,
} from "./lib/access";
import { MAX_PHOTOS_PER_SCENE, MAX_SCENES_PER_ROOM } from "./lib/files";
import { firstWorld, openingVersion } from "./lib/rooms";
import { releasePhotos } from "./lib/evidence";
import { deleteAsset, keepAsset } from "./assets";
import { holdsAnything } from "./erase";
import { internal } from "./_generated/api";

/**
 * A room at different times. Each version has one scene and its own memories.
 * A version without a stored scene shows the built-in lounge.
 */
const arrangement = {
  startView: v.object({
    camera: v.array(v.number()),
    target: v.array(v.number()),
    /** How far the view may turn, for a room made from one photo. */
    orbit: v.optional(v.number()),
  }),
  /** Sixteen numbers, column by column. */
  transform: v.array(v.number()),
};

function requireNumbers(values: number[], count: number) {
  if (
    values.length !== count ||
    values.some((n) => !Number.isFinite(n) || Math.abs(n) > 10_000)
  )
    throw new ConvexError("Invalid viewpoint");
}
function checkView(view: Doc<"worldVersions">["startView"]) {
  if (!view) return;
  requireNumbers(view.camera, 3);
  requireNumbers(view.target, 3);
  if (view.orbit !== undefined && !(view.orbit >= 0.05 && view.orbit <= Math.PI))
    throw new ConvexError("Invalid viewpoint");
}

/** A scene is named by its date unless someone gave it a name. */
function checkWords(args: {
  approximateDate: string;
  name?: string;
  provenance?: string;
}) {
  const approximateDate = args.approximateDate.trim();
  const provenance = args.provenance?.trim() || undefined;
  const eraLabel = args.name?.trim() || approximateDate;
  if (!approximateDate)
    throw new ConvexError(
      "Say when the room looked like this. A guess is fine.",
    );
  if (
    approximateDate.length > 100 ||
    eraLabel.length > 100 ||
    (provenance?.length ?? 0) > 200
  )
    throw new ConvexError("Use fewer words.");
  return { approximateDate, eraLabel, provenance };
}

async function versionsOf(ctx: QueryCtx, world: Doc<"worlds">) {
  return await ctx.db
    .query("worldVersions")
    .withIndex("by_workspace_world", (q) =>
      q.eq("workspaceId", world.workspaceId).eq("worldId", world._id),
    )
    .take(MAX_SCENES_PER_ROOM + 1);
}
async function holdsMemories(ctx: QueryCtx, version: Doc<"worldVersions">) {
  const memory = await ctx.db
    .query("memories")
    .withIndex("by_workspace_version", (q) =>
      q.eq("workspaceId", version.workspaceId).eq("versionId", version._id),
    )
    .first();
  return !!memory;
}

/** Every version of the room, in the order they were added. */
export const versions = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { user, membership } = await requireMember(ctx, workspaceId);
    const world = await firstWorld(ctx, workspaceId);
    if (!world) return [];
    const opening = await openingVersion(ctx, world);
    const isOwner = membership.role === "owner";
    const canEdit = membership.role !== "viewer";
    return await Promise.all(
      (await versionsOf(ctx, world)).map(async (version) => {
        const scene =
          version.sceneAssetId &&
          (await ctx.db.get("assets", version.sceneAssetId));
        const photos = await Promise.all(
          (scene?.parentAssetIds ?? []).map((id) => ctx.db.get("assets", id)),
        );
        return {
          _id: version._id,
          eraLabel: version.eraLabel,
          approximateDate: version.approximateDate ?? null,
          provenance: version.provenance ?? null,
          startView: version.startView ?? null,
          transform: version.transform ?? null,
          opening: version._id === opening?._id,
          hasMemories: await holdsMemories(ctx, version),
          canAdd: canEdit,
          canChange: isOwner || (canEdit && version.createdBy === user.subject),
          // Only the owner may delete what other people put in a scene.
          canRemove:
            isOwner ||
            (canEdit &&
              version.createdBy === user.subject &&
              !(await holdsAnything(ctx, version))),
          canSetOpening: isOwner,
          // Never the storage ID. The file is fetched by its asset ID.
          scene: scene
            ? {
                assetId: scene._id,
                contentType: scene.contentType,
                sizeBytes: scene.sizeBytes,
                sha256: scene.sha256,
              }
            : null,
          photos: photos.flatMap((photo) =>
            photo
              ? { assetId: photo._id, name: photo.name, sha256: photo.sha256 }
              : [],
          ),
        };
      }),
    );
  },
});

/** Adds a dated scene from files that were already uploaded. */
export const addVersion = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    sceneAssetId: v.id("assets"),
    photoAssetIds: v.array(v.id("assets")),
    approximateDate: v.string(),
    name: v.optional(v.string()),
    provenance: v.optional(v.string()),
    ...arrangement,
  },
  handler: async (ctx, args): Promise<Id<"worldVersions">> => {
    const { user } = await requireEditor(ctx, args.workspaceId);
    const words = checkWords(args);
    checkView(args.startView);
    requireNumbers(args.transform, 16);
    const world = await firstWorld(ctx, args.workspaceId);
    if (!world) throw new ConvexError("Room unavailable");
    const existing = await versionsOf(ctx, world);
    if (existing.length >= MAX_SCENES_PER_ROOM)
      throw new ConvexError(
        `A room can hold ${MAX_SCENES_PER_ROOM} scenes. Remove one first.`,
      );
    if (existing.some((version) => version.sceneAssetId === args.sceneAssetId))
      throw new ConvexError("This scene is already in the room.");
    const photoIds = [...new Set(args.photoAssetIds)];
    if (photoIds.length > MAX_PHOTOS_PER_SCENE)
      throw new ConvexError(`Choose up to ${MAX_PHOTOS_PER_SCENE} photos.`);

    await keepAsset(ctx, args.workspaceId, args.sceneAssetId, "scene");
    for (const id of photoIds)
      await keepAsset(ctx, args.workspaceId, id, "photo");
    await ctx.db.patch("assets", args.sceneAssetId, {
      parentAssetIds: photoIds,
    });
    const opening = await openingVersion(ctx, world);
    const versionId = await ctx.db.insert("worldVersions", {
      workspaceId: args.workspaceId,
      worldId: world._id,
      sceneAssetId: args.sceneAssetId,
      ...words,
      startView: args.startView,
      transform: args.transform,
      createdBy: user.subject,
    });
    // The lounge only stands in until the room has a scene of its own.
    if (!opening?.sceneAssetId)
      await ctx.db.patch("worlds", world._id, { activeVersionId: versionId });
    return versionId;
  },
});

async function requireChangeable(
  ctx: MutationCtx,
  workspaceId: Id<"workspaces">,
  versionId: Id<"worldVersions">,
) {
  await requireMember(ctx, workspaceId);
  const version = await requireVersion(ctx, workspaceId, versionId);
  // Versions made with the room have no creator, so only the owner may change them.
  await requireAuthorOrOwner(ctx, {
    workspaceId,
    author: version.createdBy ?? "",
  });
  return version;
}

/** Changes the words on a scene. */
export const describe = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    approximateDate: v.string(),
    name: v.optional(v.string()),
    provenance: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    await requireChangeable(ctx, args.workspaceId, args.versionId);
    await ctx.db.patch("worldVersions", args.versionId, checkWords(args));
  },
});

/** Changes how a scene opens. Memories are placed in it, so it cannot turn under them. */
export const arrange = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    ...arrangement,
  },
  handler: async (ctx, { workspaceId, versionId, startView, transform }) => {
    const version = await requireChangeable(ctx, workspaceId, versionId);
    if (!version.sceneAssetId)
      throw new ConvexError("The lounge cannot be changed.");
    checkView(startView);
    requireNumbers(transform, 16);
    const turned = transform.some((n, i) => n !== version.transform?.[i]);
    if (turned && (await holdsMemories(ctx, version)))
      throw new ConvexError(
        "This scene has memories in it, so it cannot be turned.",
      );
    await ctx.db.patch("worldVersions", versionId, { startView, transform });
  },
});

/** Chooses the scene everyone sees first. */
export const setOpening = mutation({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, { workspaceId, versionId }) => {
    await requireOwner(ctx, workspaceId);
    const version = await requireVersion(ctx, workspaceId, versionId);
    await ctx.db.patch("worlds", version.worldId, {
      activeVersionId: versionId,
    });
  },
});

/**
 * Removes a scene with everything in it. The scene goes at once, and what people
 * put in it is erased right after, see convex/erase.ts. An editor can only
 * remove a scene of their own that is still empty.
 */
export const removeVersion = mutation({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, { workspaceId, versionId }) => {
    const version = await requireChangeable(ctx, workspaceId, versionId);
    const { user, membership } = await requireMember(ctx, workspaceId);
    if (membership.role !== "owner" && (await holdsAnything(ctx, version)))
      throw new ConvexError(
        "People have added to this scene, so only the owner can remove it.",
      );
    const world = (await ctx.db.get("worlds", version.worldId))!;
    const others = (await versionsOf(ctx, world)).filter(
      ({ _id }) => _id !== versionId,
    );
    if (!others.length) throw new ConvexError("A room needs one scene.");
    await ctx.db.delete("worldVersions", versionId);
    if (world.activeVersionId === versionId)
      await ctx.db.patch("worlds", world._id, {
        activeVersionId: (
          others.find((other) => other.sceneAssetId) ?? others[0]
        )._id,
      });
    await ctx.scheduler.runAfter(0, internal.erase.scene, {
      workspaceId,
      versionId,
      actor: user.subject,
    });
    if (!version.sceneAssetId) return;

    const scene = await ctx.db.get("assets", version.sceneAssetId);
    await deleteAsset(ctx, version.sceneAssetId);
    await releasePhotos(ctx, workspaceId, scene?.parentAssetIds ?? []);
  },
});
