import "server-only";
import { fetchAction } from "convex/nextjs";
import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";

/** Provider credentials stay on Convex; the caller supplies only their verified access token. */
export async function listUserCloudConnections(accessToken: string, workspaceId: Id<"workspaces">) {
  return fetchAction(api.cloudProvider.list, { workspaceId }, { token: accessToken });
}

export async function createCloudConnection(accessToken: string, workspaceId: Id<"workspaces">, callbackUrl: string) {
  return fetchAction(api.cloudProvider.link, { workspaceId, callbackUrl }, { token: accessToken });
}
