import { authorizedRoom, refusal } from "@/server/authorized-room";
import { listUserCloudConnections } from "@/server/integrations/cloud-connections";
export async function GET() {
  try {
    const { accessToken, room } = await authorizedRoom();
    const result = await listUserCloudConnections(accessToken, room.workspaceId);
    return Response.json(
      result,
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
