"use node";
import { Composio } from "@composio/core";
import { ConvexError, v } from "convex/values";
import { action, env } from "./_generated/server";
import { internal } from "./_generated/api";

function client() {
  if (env.COMPOSIO_FREE_ACCESS_CONFIRMED !== "true" || !env.COMPOSIO_AUTH_CONFIG_ID)
    throw new ConvexError("Free cloud connection setup is not enabled");
  if (env.COMPOSIO_API_KEY) return new Composio({ apiKey: env.COMPOSIO_API_KEY });
  if (!env.COMPOSIO_USER_API_KEY || !env.COMPOSIO_ORG_ID || !env.COMPOSIO_PROJECT_ID)
    throw new ConvexError("Cloud connection credentials are not configured");
  return new Composio({
    apiKey: null,
    userApiKey: env.COMPOSIO_USER_API_KEY,
    defaultHeaders: {
      "x-org-id": env.COMPOSIO_ORG_ID,
      "x-project-id": env.COMPOSIO_PROJECT_ID,
    },
  });
}

export const list = action({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, args): Promise<{ count: number; hasMore: boolean }> => {
    const subject: string = await ctx.runQuery(internal.cloud.authorize, { ...args, write: false });
    try {
      const result = await client().connectedAccounts.list({
        userIds: [subject],
        authConfigIds: [env.COMPOSIO_AUTH_CONFIG_ID!],
        statuses: ["ACTIVE"],
      });
      return { count: result.items.filter((account) => account.status === "ACTIVE").length, hasMore: !!result.nextCursor };
    } catch {
      throw new ConvexError("Cloud connections unavailable. Confirm free setup and try again.");
    }
  },
});

export const link = action({
  args: { workspaceId: v.id("workspaces"), callbackUrl: v.string() },
  handler: async (ctx, args): Promise<string> => {
    const subject: string = await ctx.runQuery(internal.cloud.authorize, {
      workspaceId: args.workspaceId, write: true,
    });
    const callback = new URL(args.callbackUrl);
    if (
      callback.origin !== (env.AFTERIMAGE_APP_ORIGIN ?? "http://localhost:3000") ||
      callback.pathname !== "/connections" || callback.search || callback.hash ||
      callback.username || callback.password
    ) throw new ConvexError("Cloud connection callback rejected");
    try {
      const result = await client().connectedAccounts.link(subject, env.COMPOSIO_AUTH_CONFIG_ID!, {
        callbackUrl: callback.toString(),
      });
      if (!result.redirectUrl || new URL(result.redirectUrl).protocol !== "https:")
        throw new Error("Missing secure authorization link");
      return result.redirectUrl;
    } catch {
      throw new ConvexError("Could not create your cloud connection link. Try again.");
    }
  },
});

/**
 * Removes the person's cloud connections, before their account is deleted.
 * Without free setup there are none to remove.
 */
export const forget = action({
  args: {},
  handler: async (ctx): Promise<number> => {
    const subject: string = await ctx.runQuery(internal.cloud.self, {});
    if (env.COMPOSIO_FREE_ACCESS_CONFIRMED !== "true" || !env.COMPOSIO_AUTH_CONFIG_ID) return 0;
    try {
      const composio = client();
      const result = await composio.connectedAccounts.list({ userIds: [subject] });
      for (const account of result.items) await composio.connectedAccounts.delete(account.id);
      return result.items.length;
    } catch {
      throw new ConvexError("Could not remove your Google Drive connection. Try again.");
    }
  },
});
