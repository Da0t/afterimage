import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { requireMember, requireOwner, requireUser } from "./lib/access";
import { closeRoom } from "./erase";
import { allMemberships } from "./lib/rooms";

function roomName(name: string) {
  const title = name.trim();
  if (!title || title.length > 100)
    throw new ConvexError("Choose a name between 1 and 100 characters");
  return title;
}
export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await requireUser(ctx);
    const workspaceId = await ctx.db.insert("workspaces", {
      name: roomName(name),
      ownerSubject: user.subject,
    });
    await ctx.db.insert("memberships", {
      workspaceId,
      subject: user.subject,
      role: "owner",
    });
    return workspaceId;
  },
});
export const get = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireMember(ctx, workspaceId);
    return await ctx.db.get("workspaces", workspaceId);
  },
});
/** The rooms this person can open, with their role in each. The default comes first. */
export const mine = query({
  args: {},
  handler: async (ctx) => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) return [];
    const rooms = [];
    for (const { workspaceId, role } of await allMemberships(
      ctx,
      user.subject,
    )) {
      const workspace = await ctx.db.get("workspaces", workspaceId);
      if (workspace) rooms.push({ workspaceId, role, name: workspace.name });
    }
    return rooms;
  },
});
export const rename = mutation({
  args: { workspaceId: v.id("workspaces"), name: v.string() },
  handler: async (ctx, { workspaceId, name }) => {
    await requireOwner(ctx, workspaceId);
    await ctx.db.patch("workspaces", workspaceId, { name: roomName(name) });
  },
});
/**
 * Deletes the room for everyone, with all that anyone put in it. It closes at
 * once. What was inside is erased right after, see convex/erase.ts.
 */
export const remove = mutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    await requireOwner(ctx, workspaceId);
    await closeRoom(ctx, workspaceId);
  },
});
