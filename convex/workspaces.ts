import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
import { requireMember, requireUser } from "./lib/access";
export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await requireUser(ctx);
    const title = name.trim();
    if (!title || title.length > 100)
      throw new ConvexError("Choose a name between 1 and 100 characters");
    const workspaceId = await ctx.db.insert("workspaces", {
      name: title,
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
