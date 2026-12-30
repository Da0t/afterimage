import { authorizedRoom, refusal } from "@/server/authorized-room";
import { listUserCloudConnections } from "@/server/integrations/cloud-connections";
export async function GET() {
  try {
    const { user } = await authorizedRoom();
    const result = await listUserCloudConnections(user.id);
    return Response.json(
      { count: result.items?.length ?? 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    return Response.json(
      { error: "Cloud imports are not configured for this room." },
      { status: 503 },
    );
  }
}
