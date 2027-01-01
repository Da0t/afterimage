import { ConvexError, v } from "convex/values";
import { internalQuery, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { requireOwner, requireVersion } from "./lib/access";

/**
 * Read-only links. The owner makes one for a version of the room; anyone who
 * has it sees that version's scene and the words of its memories, never who
 * wrote them, the room's other versions, its photos or its members.
 */

const MOST_LINKS = 5,
  MOST_MEMORIES = 100;

export async function hashToken(token: string) {
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)),
  );
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The same answer for a wrong, revoked or malformed link. */
export async function findLink(ctx: QueryCtx, token: string) {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token))
    throw new ConvexError("Link unavailable");
  const tokenHash = await hashToken(token);
  const link = await ctx.db
    .query("shareLinks")
    .withIndex("by_token", (q) => q.eq("tokenHash", tokenHash))
    .unique();
  if (!link || link.revoked) throw new ConvexError("Link unavailable");
  const version = await ctx.db.get("worldVersions", link.versionId);
  if (!version || version.workspaceId !== link.workspaceId)
    throw new ConvexError("Link unavailable");
  return { link, version };
}

async function activeLinks(ctx: QueryCtx, versionId: Id<"worldVersions">) {
  return (
    await ctx.db
      .query("shareLinks")
      .withIndex("by_version", (q) => q.eq("versionId", versionId))
      .take(50)
  ).filter((link) => !link.revoked);
}

export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    versionId: v.id("worldVersions"),
    // The browser makes the link and sends only its hash, as for invitations.
    tokenHash: v.string(),
  },
  handler: async (ctx, { workspaceId, versionId, tokenHash }) => {
    const { user } = await requireOwner(ctx, workspaceId);
    await requireVersion(ctx, workspaceId, versionId);
    if (!/^[0-9a-f]{64}$/.test(tokenHash))
      throw new ConvexError("Invalid link");
    if ((await activeLinks(ctx, versionId)).length >= MOST_LINKS)
      throw new ConvexError(
        `A room can have ${MOST_LINKS} links at a time. Turn one off first.`,
      );
    return await ctx.db.insert("shareLinks", {
      workspaceId,
      versionId,
      tokenHash,
      createdBy: user.subject,
    });
  },
});

export const list = query({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, { workspaceId, versionId }) => {
    await requireOwner(ctx, workspaceId);
    await requireVersion(ctx, workspaceId, versionId);
    return (await activeLinks(ctx, versionId)).map((link) => ({
      _id: link._id,
      createdAt: link._creationTime,
    }));
  },
});

export const revoke = mutation({
  args: { workspaceId: v.id("workspaces"), linkId: v.id("shareLinks") },
  handler: async (ctx, { workspaceId, linkId }) => {
    await requireOwner(ctx, workspaceId);
    const link = await ctx.db.get("shareLinks", linkId);
    if (!link || link.workspaceId !== workspaceId)
      throw new ConvexError("Link unavailable");
    await ctx.db.patch("shareLinks", linkId, { revoked: true });
  },
});

/** What a link shows, or null for a link that does not work. Needs no sign-in. */
export const open = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const found = await findLink(ctx, token).catch(() => null);
    if (!found) return null;
    const { version } = found;
    const world = await ctx.db.get("worlds", version.worldId);
    const scene =
      version.sceneAssetId && (await ctx.db.get("assets", version.sceneAssetId));
    const notes = await ctx.db
      .query("memories")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", version.workspaceId).eq("versionId", version._id),
      )
      .order("desc")
      .take(MOST_MEMORIES);
    return {
      title: world?.title ?? "A room",
      eraLabel: version.eraLabel,
      approximateDate: version.approximateDate ?? null,
      startView: version.startView ?? null,
      transform: version.transform ?? null,
      scene: scene ? { contentType: scene.contentType } : null,
      memories: notes.map((note) => ({
        id: note._id,
        text: note.text,
        memoryDate: note.memoryDate,
        position: note.position,
        camera: note.camera,
        target: note.target,
      })),
    };
  },
});

/** The stored scene behind a link, for the HTTP route. */
export const sceneFile = internalQuery({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const { version } = await findLink(ctx, token);
    const scene =
      version.sceneAssetId && (await ctx.db.get("assets", version.sceneAssetId));
    if (!scene) throw new ConvexError("Link unavailable");
    return {
      storageId: scene.storageId,
      contentType: scene.contentType,
      sha256: scene.sha256,
    };
  },
});
