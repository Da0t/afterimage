import { requireOwner, requireMember, requireVersion } from "./lib/access";
import { mutation, query, internalMutation, env } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { record } from "./lib/activity";
import { queueSearch } from "./searchQueue";
export async function digest(value: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}
async function access(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  versionId: Id<"worldVersions">,
  owner = false,
) {
  const grant = owner
    ? await requireOwner(ctx, workspaceId)
    : await requireMember(ctx, workspaceId);
  await requireVersion(ctx, workspaceId, versionId);
  return { user: grant.user, member: grant.membership };
}
export const pairCode = mutation({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args) => {
    const { user } = await access(ctx, args.workspaceId, args.versionId, true);
    if (
      env.PHOTON_FREE_ACCESS_CONFIRMED !== "true" ||
      !env.PHOTON_SIGNING_SECRET ||
      !env.PHOTON_WEBHOOK_ID
    )
      throw new ConvexError("Free Photon project is not configured");
    const code = crypto.randomUUID().replace(/-/g, "");
    await ctx.db.insert("photonCodes", {
      ...args,
      codeHash: await digest(code),
      expiresAt: Date.now() + 600000,
      owner: user.subject,
      used: false,
    });
    return code;
  },
});
export const list = query({
  args: { workspaceId: v.id("workspaces"), versionId: v.id("worldVersions") },
  handler: async (ctx, args) => {
    const { member } = await access(ctx, args.workspaceId, args.versionId);
    const items = await ctx.db
      .query("contributions")
      .withIndex("by_workspace_version", (q) =>
        q.eq("workspaceId", args.workspaceId).eq("versionId", args.versionId),
      )
      .order("desc")
      .take(50);
    const pairs = await ctx.db
      .query("photonPairs")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", args.workspaceId))
      .take(50);
    return {
      owner: member.role === "owner",
      editor: member.role !== "viewer",
      configured:
        env.PHOTON_FREE_ACCESS_CONFIRMED === "true" &&
        !!env.PHOTON_SIGNING_SECRET &&
        !!env.PHOTON_WEBHOOK_ID,
      items,
      pairs: pairs.map((pair) => ({
        _id: pair._id,
        versionId: pair.versionId,
        active: pair.active,
      })),
    };
  },
});
export const receive = internalMutation({
  args: {
    eventHash: v.string(),
    senderHash: v.string(),
    text: v.string(),
    sentAt: v.string(),
  },
  handler: async (ctx, args) => {
    const event = await ctx.db
      .query("photonEvents")
      .withIndex("by_hash", (q) => q.eq("eventHash", args.eventHash))
      .unique();
    if (event) return;
    await ctx.db.insert("photonEvents", { eventHash: args.eventHash });
    const code = args.text.match(/^AFTERIMAGE ([a-f0-9]{32})$/i)?.[1];
    if (code) {
      const hash = await digest(code.toLowerCase());
      const request = await ctx.db
        .query("photonCodes")
        .withIndex("by_hash", (q) => q.eq("codeHash", hash))
        .unique();
      if (!request || request.used || request.expiresAt < Date.now()) return;
      const membership = await ctx.db
        .query("memberships")
        .withIndex("by_workspace_subject", (q) =>
          q.eq("workspaceId", request.workspaceId).eq("subject", request.owner),
        )
        .unique();
      if (membership?.role !== "owner") return;
      const existing = await ctx.db
        .query("photonPairs")
        .withIndex("by_sender", (q) => q.eq("senderHash", args.senderHash))
        .unique();
      if (existing?.active && existing.workspaceId !== request.workspaceId)
        return;
      if (existing)
        await ctx.db.patch("photonPairs", existing._id, {
          workspaceId: request.workspaceId,
          versionId: request.versionId,
          active: true,
        });
      else
        await ctx.db.insert("photonPairs", {
          workspaceId: request.workspaceId,
          versionId: request.versionId,
          senderHash: args.senderHash,
          active: true,
        });
      await ctx.db.patch("photonCodes", request._id, { used: true });
      return;
    }
    const pair = await ctx.db
      .query("photonPairs")
      .withIndex("by_sender", (q) => q.eq("senderHash", args.senderHash))
      .unique();
    if (!pair?.active) return;
    const version = await ctx.db.get("worldVersions", pair.versionId);
    if (version?.workspaceId !== pair.workspaceId) return;
    await ctx.db.insert("contributions", {
      workspaceId: pair.workspaceId,
      versionId: pair.versionId,
      senderHash: args.senderHash,
      senderSubject: args.senderHash,
      externalEventId: args.eventHash,
      assetIds: [],
      reviewState: "pending",
      originalText: args.text,
      sentAt: args.sentAt,
      status: "pending",
    });
  },
});
export const unpair = mutation({
  args: { id: v.id("photonPairs") },
  handler: async (ctx, { id }) => {
    const pair = await ctx.db.get("photonPairs", id);
    if (!pair) throw new ConvexError("Pair unavailable");
    await access(ctx, pair.workspaceId, pair.versionId, true);
    await ctx.db.patch("photonPairs", id, { active: false });
  },
});
export const review = mutation({
  args: {
    id: v.id("contributions"),
    approve: v.boolean(),
    text: v.string(),
    memoryDate: v.string(),
    position: v.array(v.number()),
    camera: v.array(v.number()),
    target: v.array(v.number()),
  },
  handler: async (ctx, args) => {
    const item = await ctx.db.get("contributions", args.id);
    if (!item || !item.versionId || item.status !== "pending")
      throw new ConvexError("Contribution unavailable");
    const { user, member } = await access(
      ctx,
      item.workspaceId,
      item.versionId,
    );
    if (member.role === "viewer")
      throw new ConvexError("Editing permission required");
    if (args.approve) {
      const text = args.text.trim();
      if (!text || text.length > 2000 || args.memoryDate.length > 100)
        throw new ConvexError("Check memory length and date");
      for (const vector of [args.position, args.camera, args.target])
        if (
          vector.length !== 3 ||
          vector.some((n) => !Number.isFinite(n) || Math.abs(n) > 100)
        )
          throw new ConvexError("Invalid viewpoint");
      const memoryId = await ctx.db.insert("memories", {
        workspaceId: item.workspaceId,
        versionId: item.versionId,
        author: user.subject,
        text,
        memoryDate: args.memoryDate.trim() || "Unknown",
        evidenceType: "recollection",
        sourceContributionId: item._id,
        position: args.position,
        camera: args.camera,
        target: args.target,
      });
      await queueSearch(ctx, item.workspaceId, memoryId);
      await record(ctx, user.subject, "added", {
        _id: memoryId,
        workspaceId: item.workspaceId,
        versionId: item.versionId,
      });
    }
    await ctx.db.patch("contributions", item._id, {
      status: args.approve ? "approved" : "rejected",
      reviewer: user.subject,
      reviewedBy: user.subject,
      reviewState: args.approve ? "accepted" : "declined",
    });
  },
});
