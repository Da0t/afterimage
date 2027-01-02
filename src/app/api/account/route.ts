import { getWorkOS } from "@workos-inc/authkit-nextjs";
import { fetchAction, fetchMutation } from "convex/nextjs";
import { refusal, signedInUser } from "@/server/authorized-room";
import { reportFailure } from "@/server/integrations/monitoring";
import { api } from "../../../../convex/_generated/api";

/** Enough for the most rooms one person can belong to, ten at a time. */
const MOST_CALLS = 40;

/**
 * Deletes the signed-in person's account: their Google Drive connection, their
 * rooms and their place in other people's rooms, then their sign-in. Each step
 * can be run again, so a try that stops halfway can simply be repeated.
 */
export async function DELETE(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  let step: "cloud" | "rooms" | "sign-in" = "cloud";
  try {
    const { user, accessToken } = await signedInUser();
    await fetchAction(api.cloudProvider.forget, {}, { token: accessToken });
    step = "rooms";
    let calls = 0;
    while ((await fetchMutation(api.account.forget, {}, { token: accessToken })).more)
      if (++calls >= MOST_CALLS) throw new Error("Too many rooms at once");
    step = "sign-in";
    await getWorkOS().userManagement.deleteUser(user.id);
    return new Response(null, { status: 204 });
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    await reportFailure("account.failed", step);
    return Response.json(
      {
        error:
          step === "sign-in"
            ? "Your rooms are deleted, but signing in could not be removed. Try again."
            : "Could not finish deleting your account. Try again: it carries on where it stopped.",
      },
      { status: 503 },
    );
  }
}
