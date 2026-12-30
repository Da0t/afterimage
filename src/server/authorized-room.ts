import "server-only";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { fetchQuery } from "convex/nextjs";
import { api } from "../../convex/_generated/api";
export async function authorizedRoom() {
  const { user, accessToken } = await withAuth();
  if (!user || !accessToken) throw new Error("Sign in required");
  const room = await fetchQuery(api.memories.room, {}, { token: accessToken });
  if (!room) throw new Error("Create a private room first");
  await fetchQuery(
    api.workspaces.get,
    { workspaceId: room.workspaceId },
    { token: accessToken },
  );
  return { user, accessToken, room };
}
