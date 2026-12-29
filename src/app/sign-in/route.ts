import { getSignInUrl } from "@workos-inc/authkit-nextjs";
import { redirect } from "next/navigation";
import { isAuthConfigured } from "@/lib/auth-config";
export async function GET() {
  if (!isAuthConfigured())
    return new Response("Sign-in is not configured yet.", { status: 503 });
  redirect(await getSignInUrl());
}
