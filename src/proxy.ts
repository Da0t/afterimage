import { authkitProxy } from "@workos-inc/authkit-nextjs";
import {
  NextResponse,
  type NextRequest,
  type NextFetchEvent,
} from "next/server";
import { isAuthConfigured } from "@/lib/auth-config";
const auth = authkitProxy();
export default function proxy(request: NextRequest, event: NextFetchEvent) {
  return isAuthConfigured() ? auth(request, event) : NextResponse.next();
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/local-build(?:/|$)).*)"],
};
