import "server-only";
import { withAuth } from "@workos-inc/authkit-nextjs";
import { fetchQuery } from "convex/nextjs";
import { isAuthConfigured } from "@/lib/auth-config";
import { api } from "../../convex/_generated/api";

/** An expected reason to refuse a request. The message is safe to show, and it is not a failure to report. */
export class AccessError extends Error {
  constructor(
    message: string,
    readonly status: 401 | 403 | 503,
  ) {
    super(message);
  }
}
export async function signedInUser() {
  if (!isAuthConfigured())
    throw new AccessError("Sign-in is not configured yet.", 503);
  const { user, accessToken } = await withAuth();
  if (!user || !accessToken) throw new AccessError("Sign in first.", 401);
  return { user, accessToken };
}
export async function authorizedRoom() {
  const { user, accessToken } = await signedInUser();
  if (!process.env.NEXT_PUBLIC_CONVEX_URL)
    throw new AccessError("Private rooms are not configured yet.", 503);
  // Returns a room only while the person is a member of it.
  const room = await fetchQuery(api.memories.room, {}, { token: accessToken });
  if (!room) throw new AccessError("Create your private room first.", 403);
  return { user, accessToken, room };
}
/** Answers an AccessError with its own message. Null means something else went wrong. */
export function refusal(error: unknown) {
  return error instanceof AccessError
    ? Response.json({ error: error.message }, { status: error.status })
    : null;
}
