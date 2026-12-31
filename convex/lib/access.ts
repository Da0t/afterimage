import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * Every access rule lives here. Pass a workspace ID taken from a stored record
 * or from the client, and never return private data before one of these resolves.
 */
export type Role = Doc<"memberships">["role"];

export async function requireUser(ctx: QueryCtx) {
  const user = await ctx.auth.getUserIdentity();
  if (!user) throw new ConvexError("Sign in required");
  return user;
}

/** Outsiders and removed members get the same answer as for a missing room. */
export async function requireMember(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
) {
  const user = await requireUser(ctx);
  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_workspace_subject", (q) =>
      q.eq("workspaceId", workspaceId).eq("subject", user.subject),
    )
    .unique();
  if (!membership) throw new ConvexError("Room unavailable");
  return { user, membership };
}

/** Owners and editors may add content. Viewers may not. */
export async function requireEditor(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
) {
  const access = await requireMember(ctx, workspaceId);
  if (access.membership.role === "viewer")
    throw new ConvexError("Editing permission required");
  return access;
}

export async function requireOwner(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
) {
  const access = await requireMember(ctx, workspaceId);
  if (access.membership.role !== "owner")
    throw new ConvexError("Owner permission required");
  return access;
}

/**
 * Only for a person's own words. Not even the owner may rewrite those: everyone
 * else suggests a correction, which keeps both names.
 */
export async function requireAuthor(
  ctx: QueryCtx,
  record: { workspaceId: Id<"workspaces">; author: string },
) {
  const access = await requireEditor(ctx, record.workspaceId);
  if (record.author !== access.user.subject)
    throw new ConvexError("Editing permission required");
  return access;
}

/** Editors may change what they added. Owners may change what anyone added. */
export async function requireAuthorOrOwner(
  ctx: QueryCtx,
  record: { workspaceId: Id<"workspaces">; author: string },
) {
  const access = await requireEditor(ctx, record.workspaceId);
  if (
    record.author !== access.user.subject &&
    access.membership.role !== "owner"
  )
    throw new ConvexError("Editing permission required");
  return access;
}

/** Call after a membership check. Rejects a version that belongs to another room. */
export async function requireVersion(
  ctx: QueryCtx,
  workspaceId: Id<"workspaces">,
  versionId: Id<"worldVersions">,
) {
  const version = await ctx.db.get("worldVersions", versionId);
  if (version?.workspaceId !== workspaceId)
    throw new ConvexError("Room unavailable");
  return version;
}
