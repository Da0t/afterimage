import { withAuth } from "@workos-inc/authkit-nextjs";
import { reportFailure } from "@/server/integrations/monitoring";
const recent = new Map<string, number>();
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403 });
  const { user } = await withAuth();
  if (!user) return new Response(null, { status: 401 });
  if (Number(request.headers.get("content-length")) > 200)
    return new Response(null, { status: 413 });
  try {
    const { code } = await request.json();
    if (
      code !== "viewer.failed" &&
      code !== "generation.failed" &&
      code !== "transcription.failed"
    )
      return new Response(null, { status: 400 });
    if (Date.now() - (recent.get(user.id) ?? 0) > 60000) {
      if (recent.size > 500) recent.clear();
      recent.set(user.id, Date.now());
      await reportFailure(code);
    }
    return new Response(null, { status: 202 });
  } catch {
    return new Response(null, { status: 400 });
  }
}
