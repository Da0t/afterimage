import { internalMutation, mutation, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { requireOwner, requireUser } from "./lib/access";
import { MAX_MEMBERS, nameOf, setName } from "./lib/people";

export const LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_OPEN = 20;

const refusals = {
  unknown: "This invitation link is not complete, or it never existed",
  used: "This invitation was already used",
  revoked: "This invitation was cancelled",
  expired: "This invitation has expired",
};

async function hash(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

async function find(ctx: QueryCtx, token: string) {
  const tokenHash = await hash(token);
  return await ctx.db
    .query("invitations")
    .withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
    .unique();
}

async function membershipOf(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  subject: string,
) {
  return await ctx.db
    .query("memberships")
    .withIndex("by_workspace_subject", (q) =>
      q.eq("workspaceId", workspaceId).eq("subject", subject),
    )
    .unique();
}

const openIn = (ctx: QueryCtx, workspaceId: Id<"workspaces">) =>
  ctx.db
    .query("invitations")
    .withIndex("by_workspace_state", (q) =>
      q
        .eq("workspaceId", workspaceId)
        .eq("acceptedAt", undefined)
        .eq("revokedAt", undefined)
        .eq("expiredAt", undefined),
    );

/**
 * The owner's browser makes the token and sends only its SHA-256 hash, so the
 * link itself is never stored or logged here and can be shown only once.
 */
export const create = mutation({
  args: {
    workspaceId: v.id("workspaces"),
    role: v.union(v.literal("editor"), v.literal("viewer")),
    tokenHash: v.string(),
  },
  handler: async (ctx, { workspaceId, role, tokenHash }) => {
    const { user } = await requireOwner(ctx, workspaceId);
    if (!/^[0-9a-f]{64}$/.test(tokenHash))
      throw new ConvexError("Could not make this link. Try again.");
    const taken = await ctx.db
      .query("invitations")
      .withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
      .first();
    if (taken) throw new ConvexError("Could not make this link. Try again.");
    if ((await openIn(ctx, workspaceId).take(MAX_OPEN)).length >= MAX_OPEN)
      throw new ConvexError(
        `A room can have ${MAX_OPEN} unused links. Cancel one first.`,
      );
    const expiresAt = Date.now() + LIFETIME_MS;
    const invitationId = await ctx.db.insert("invitations", {
      workspaceId,
      tokenHash,
      role,
      invitedBy: user.subject,
      expiresAt,
    });
    // Queries cannot watch the clock, so this tells open pages about it.
    await ctx.scheduler.runAt(expiresAt, internal.invitations.expire, {
      invitationId,
    });
    return { invitationId, expiresAt };
  },
});

export const expire = internalMutation({
  args: { invitationId: v.id("invitations") },
  handler: async (ctx, { invitationId }) => {
    const invitation = await ctx.db.get("invitations", invitationId);
    if (invitation && !invitation.acceptedAt && !invitation.revokedAt)
      await ctx.db.patch("invitations", invitationId, {
        expiredAt: invitation.expiresAt,
      });
  },
});

/** Links that still work, newest first. */
export const list = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireOwner(ctx, workspaceId);
    const open = await openIn(ctx, workspaceId).order("desc").take(MAX_OPEN);
    return open.map(({ _id, role, expiresAt }) => ({
      invitationId: _id,
      role,
      expiresAt,
    }));
  },
});

export const revoke = mutation({
  args: { invitationId: v.id("invitations") },
  handler: async (ctx, { invitationId }) => {
    await requireUser(ctx);
    const invitation = await ctx.db.get("invitations", invitationId);
    if (!invitation) throw new ConvexError(refusals.unknown);
    await requireOwner(ctx, invitation.workspaceId);
    if (invitation.acceptedAt) throw new ConvexError(refusals.used);
    if (!invitation.revokedAt)
      await ctx.db.patch("invitations", invitationId, {
        revokedAt: Date.now(),
      });
  },
});

/**
 * What a link leads to. Works signed out, because holding a working link is
 * already enough to join. A link that no longer works names nobody.
 */
export const preview = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const invitation = await find(ctx, token);
    if (!invitation) return { status: "unknown" as const };
    const { workspaceId } = invitation;
    const workspace = await ctx.db.get("workspaces", workspaceId);
    if (!workspace) return { status: "unknown" as const };
    const user = await ctx.auth.getUserIdentity();
    if (user && (await membershipOf(ctx, workspaceId, user.subject)))
      return {
        status: "member" as const,
        workspaceId,
        roomName: workspace.name,
      };
    if (invitation.acceptedAt) return { status: "used" as const };
    if (invitation.revokedAt) return { status: "revoked" as const };
    if (invitation.expiredAt) return { status: "expired" as const };
    return {
      status: "open" as const,
      roomName: workspace.name,
      invitedBy: await nameOf(ctx, invitation.invitedBy),
      role: invitation.role,
    };
  },
});

/** Joins the room and uses the link up. The name is shown to its members. */
export const accept = mutation({
  args: { token: v.string(), name: v.string() },
  handler: async (ctx, { token, name }) => {
    const user = await requireUser(ctx);
    const invitation = await find(ctx, token);
    if (!invitation) throw new ConvexError(refusals.unknown);
    const { workspaceId, role } = invitation;
    // The links of a deleted room are erased a moment after the room itself.
    if (!(await ctx.db.get("workspaces", workspaceId)))
      throw new ConvexError(refusals.unknown);
    // An owner trying their own link, or a member opening it again, keeps
    // their role and leaves the link for the person it was meant for.
    if (await membershipOf(ctx, workspaceId, user.subject)) return workspaceId;
    if (invitation.acceptedAt) throw new ConvexError(refusals.used);
    if (invitation.revokedAt) throw new ConvexError(refusals.revoked);
    if (invitation.expiredAt || invitation.expiresAt <= Date.now())
      throw new ConvexError(refusals.expired);
    const members = await ctx.db
      .query("memberships")
      .withIndex("by_workspace_subject", (q) =>
        q.eq("workspaceId", workspaceId),
      )
      .take(MAX_MEMBERS);
    if (members.length >= MAX_MEMBERS)
      throw new ConvexError("This room is full");
    await setName(ctx, user.subject, name);
    await ctx.db.insert("memberships", {
      workspaceId,
      subject: user.subject,
      role,
    });
    await ctx.db.patch("invitations", invitation._id, {
      acceptedBy: user.subject,
      acceptedAt: Date.now(),
    });
    return workspaceId;
  },
});
