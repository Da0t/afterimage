import { handleAuth } from "@workos-inc/authkit-nextjs";
import { isAuthConfigured } from "@/lib/auth-config";
export async function GET(request: import("next/server").NextRequest) {
  if (!isAuthConfigured())
    return new Response("Sign-in is not configured yet.", { status: 503 });
  return handleAuth({ returnPathname: "/" })(request);
}
