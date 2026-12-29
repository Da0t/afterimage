import { mutation, query } from "./_generated/server";
import { v, ConvexError } from "convex/values";
export const create = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await ctx.auth.getUserIdentity();
    if (!user) throw new ConvexError("Sign in required");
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
    const user = await ctx.auth.getUserIdentity();
    if (!user) throw new ConvexError("Sign in required");
    const member = await ctx.db
      .query("memberships")
      .withIndex("by_workspace_subject", (q) =>
        q.eq("workspaceId", workspaceId).eq("subject", user.subject),
      )
      .unique();
    if (!member) throw new ConvexError("Workspace unavailable");
    return await ctx.db.get("workspaces", workspaceId);
  },
});
