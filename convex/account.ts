import { mutation, query } from "./_generated/server";
import { requireUser } from "./lib/access";
import { allMemberships } from "./lib/rooms";
import { closeRoom } from "./erase";

/**
 * Deleting an account. The rooms the person owns go with everything in them,
 * for everyone, the same way as "Delete this room". In other people's rooms
 * they stop being a member, and what they wrote there stays, as when they leave.
 */

/** What deleting the account would take with it, to say before it happens. */
export const contents = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const memberships = await allMemberships(ctx, user.subject);
    const owned = memberships.filter(({ role }) => role === "owner");
    let sharedWith = 0;
    for (const { workspaceId } of owned) {
      const others = await ctx.db
        .query("memberships")
        .withIndex("by_workspace_subject", (q) => q.eq("workspaceId", workspaceId))
        .take(2);
      if (others.length > 1) sharedWith++;
    }
    return {
      owned: owned.length,
      /** Owned rooms that someone else can open too: they lose them. */
      sharedWith,
      joined: memberships.length - owned.length,
    };
  },
});

/** Rooms closed in one call, so a call stays within what one mutation may touch. */
const ROOMS_AT_ONCE = 10;

/**
 * Takes the person out of everything here, a few rooms a call. Returns whether
 * any is left: the caller repeats until none is. Their profile goes last.
 * The server then deletes their sign-in, see src/app/api/account/route.ts.
 */
export const forget = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const memberships = await allMemberships(ctx, user.subject);
    for (const membership of memberships.slice(0, ROOMS_AT_ONCE)) {
      if (membership.role === "owner")
        await closeRoom(ctx, membership.workspaceId);
      else await ctx.db.delete("memberships", membership._id);
    }
    if (memberships.length > ROOMS_AT_ONCE) return { more: true };
    const profile = await ctx.db
      .query("users")
      .withIndex("by_subject", (q) => q.eq("subject", user.subject))
      .unique();
    if (profile) await ctx.db.delete("users", profile._id);
    return { more: false };
  },
});
