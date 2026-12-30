import { withAuth } from "@workos-inc/authkit-nextjs";
import { connectionDefinitions } from "@/lib/connections";
export async function GET() {
  const { user } = await withAuth();
  if (!user) return new Response("Sign in required", { status: 401 });
  return Response.json(
    connectionDefinitions.map((item) => ({
      ...item,
      configured:
        item.keys.length > 0 && item.keys.every((key) => !!process.env[key]),
      enabled: !!item.flag && process.env[item.flag] === "true",
    })),
    { headers: { "Cache-Control": "no-store" } },
  );
}
