import { query, internalQuery, env } from "./_generated/server";
import { requireEditor, requireMember, requireUser } from "./lib/access";
import { v } from "convex/values";

export const configuration = query({
  args: {},
  handler: async (ctx) => {
    await requireUser(ctx);
    const credential = !!env.COMPOSIO_API_KEY || !!(
      env.COMPOSIO_USER_API_KEY && env.COMPOSIO_ORG_ID && env.COMPOSIO_PROJECT_ID
    );
    return {
      configured: credential && !!env.COMPOSIO_AUTH_CONFIG_ID,
      enabled: env.COMPOSIO_FREE_ACCESS_CONFIRMED === "true",
    };
  },
});

export const authorize = internalQuery({
  args: { workspaceId: v.id("workspaces"), write: v.boolean() },
  handler: async (ctx, { workspaceId, write }) => {
    const access = write
      ? await requireEditor(ctx, workspaceId)
      : await requireMember(ctx, workspaceId);
    return access.user.subject;
  },
});

/** The signed-in person, for removing their own connections. */
export const self = internalQuery({
  args: {},
  handler: async (ctx) => (await requireUser(ctx)).subject,
});
