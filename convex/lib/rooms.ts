import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/** A person's own rooms come first, then the ones they were invited to. */
const roleOrder = ["owner", "editor", "viewer"] as const;

/**
 * The room to open when none was chosen: the first one in that order.
 * Memberships decide this, so removed members get nothing.
 */
export async function defaultMembership(ctx: QueryCtx, subject: string) {
  for (const role of roleOrder) {
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_subject_role", (q) =>
        q.eq("subject", subject).eq("role", role),
      )
      .first();
    if (membership) return membership;
  }
  return null;
}

/** Every room a person can open. The first one is their default room. */
export async function allMemberships(ctx: QueryCtx, subject: string) {
  const found: Doc<"memberships">[] = [];
  for (const role of roleOrder)
    found.push(
      ...(await ctx.db
        .query("memberships")
        .withIndex("by_subject_role", (q) =>
          q.eq("subject", subject).eq("role", role),
        )
        .take(100)),
    );
  return found;
}

export async function firstWorld(ctx: QueryCtx, workspaceId: Id<"workspaces">) {
  return await ctx.db
    .query("worlds")
    .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
    .first();
}

/** The scene version a room opens on: the chosen one, or else the oldest. */
export async function openingVersion(ctx: QueryCtx, world: Doc<"worlds">) {
  if (world.activeVersionId) {
    const chosen = await ctx.db.get("worldVersions", world.activeVersionId);
    if (chosen?.worldId === world._id) return chosen;
  }
  return await ctx.db
    .query("worldVersions")
    .withIndex("by_workspace_world", (q) =>
      q.eq("workspaceId", world.workspaceId).eq("worldId", world._id),
    )
    .first();
}
