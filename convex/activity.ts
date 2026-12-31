import { query } from "./_generated/server";
import { v } from "convex/values";
import { requireMember } from "./lib/access";
import type { Action } from "./lib/activity";
import { nameOf } from "./lib/people";

/** The latest changes to the memories of a room, newest first. */
export const list = query({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }) => {
    const { user } = await requireMember(ctx, workspaceId);
    const rows = await ctx.db
      .query("activity")
      .withIndex("by_workspace", (q) => q.eq("workspaceId", workspaceId))
      .order("desc")
      .take(50);
    const person = async (subject: string) => ({
      name: await nameOf(ctx, subject),
      you: subject === user.subject,
    });
    return await Promise.all(
      rows.map(async (row) => {
        const memory =
          row.memoryId && (await ctx.db.get("memories", row.memoryId));
        return {
          _id: row._id,
          at: row._creationTime,
          action: row.action as Action,
          actor: await person(row.actor),
          about: row.about === undefined ? null : await person(row.about),
          // As it reads now. Null once the memory is deleted.
          memory: memory
            ? {
                _id: memory._id,
                versionId: memory.versionId,
                camera: memory.camera,
                target: memory.target,
                opening: memory.text.slice(0, 120),
              }
            : null,
        };
      }),
    );
  },
});
