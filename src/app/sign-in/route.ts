import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { isAuthConfigured } from "@/lib/auth-config";
/** `?to=join` comes back to the invitation, which waits in the browser. */
export async function GET(request: NextRequest) {
  if (!isAuthConfigured())
    return new Response("Sign-in is not configured yet.", { status: 503 });
  const joining = request.nextUrl.searchParams.get("to") === "join";
  redirect(await getSignInUrl(joining ? { returnTo: "/join" } : {}));
}
