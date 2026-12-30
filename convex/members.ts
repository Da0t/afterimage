import { mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { v, ConvexError } from "convex/values";
import { requireMember, requireOwner, requireUser } from "./lib/access";
import { MAX_MEMBERS, nameOf, setName } from "./lib/people";

const roleOrder = { owner: 0, editor: 1, viewer: 2 };

/** Everyone in the room, visible to everyone in the room. */
export const list = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { user } = await requireMember(ctx, workspaceId);
    const memberships = await ctx.db
      .query("memberships")
      .withIndex("by_workspace_subject", (q) =>
        q.eq("workspaceId", workspaceId),
      )
      .take(MAX_MEMBERS);
    const members = await Promise.all(
      memberships.map(async ({ _id, _creationTime, subject, role }) => ({
        membershipId: _id,
        joinedAt: _creationTime,
        name: await nameOf(ctx, subject),
        role,
        you: subject === user.subject,
      })),
    );
    return members.sort(
      (a, b) =>
        roleOrder[a.role] - roleOrder[b.role] || a.joinedAt - b.joinedAt,
    );
  },
});

/** The name this person chose, or null before they choose one. */
export const myName = query({
  args: {},
  handler: async (ctx) => {
    const user = await ctx.auth.getUserIdentity();
    return user && (await nameOf(ctx, user.subject));
  },
});

/** One name per person, shown in every room they are in. */
export const rename = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await requireUser(ctx);
    await setName(ctx, user.subject, name);
  },
});

/** Only the owner manages people, and a room always keeps its owner. */
async function requireManageable(
  ctx: MutationCtx,
  membershipId: Id<"memberships">,
) {
  // Signed-out callers learn nothing about which memberships exist.
  await requireUser(ctx);
  const membership = await ctx.db.get("memberships", membershipId);
  if (!membership) throw new ConvexError("This person already left the room");
  await requireOwner(ctx, membership.workspaceId);
  if (membership.role === "owner")
    throw new ConvexError("The owner of a room cannot be changed or removed");
  return membership;
}

export const changeRole = mutation({
  args: {
    membershipId: v.id("memberships"),
    role: v.union(v.literal("editor"), v.literal("viewer")),
  },
  handler: async (ctx, { membershipId, role }) => {
    await requireManageable(ctx, membershipId);
    await ctx.db.patch("memberships", membershipId, { role });
  },
});

/** Ends access at once. What the person wrote stays, under their name. */
export const remove = mutation({
  args: { membershipId: v.id("memberships") },
  handler: async (ctx, { membershipId }) => {
    await requireManageable(ctx, membershipId);
    await ctx.db.delete("memberships", membershipId);
  },
});

export const leave = mutation({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { membership } = await requireMember(ctx, workspaceId);
    if (membership.role === "owner")
      throw new ConvexError("The owner of a room cannot leave it");
    await ctx.db.delete("memberships", membership._id);
  },
});
