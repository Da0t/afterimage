import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * The room to open when none was chosen: the person's own room first, then one
 * they were invited to. Memberships decide this, so removed members get nothing.
 */
export async function defaultMembership(ctx: QueryCtx, subject: string) {
  for (const role of ["owner", "editor", "viewer"] as const) {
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
