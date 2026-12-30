import { withAuth } from "@workos-inc/authkit-nextjs";
import { fetchAction } from "convex/nextjs";
import { api } from "../../../../../convex/_generated/api";
import type { Id } from "../../../../../convex/_generated/dataModel";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { user, accessToken } = await withAuth();
    if (!user || !accessToken)
      return new Response("Sign in required", { status: 401 });
    const { id } = await params;
    const audio = await fetchAction(
      api.voiceProvider.download,
      { id: id as Id<"recordings"> },
      { token: accessToken },
    );
    return new Response(audio.bytes, {
      headers: {
        "Content-Type": audio.mime,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Recording unavailable", { status: 404 });
  }
}
