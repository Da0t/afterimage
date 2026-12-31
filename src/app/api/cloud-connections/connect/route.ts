import { authorizedRoom } from "@/server/authorized-room";
import { createCloudConnection } from "@/server/integrations/cloud-connections";
export async function POST(request: Request) {
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response("Origin rejected", { status: 403 });
  try {
    const { accessToken, room } = await authorizedRoom();
    const url = await createCloudConnection(
      accessToken,
      room.workspaceId,
      new URL("/connections", request.url).toString(),
    );
    return Response.json({ url }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json(
      {
        error:
          "Configure the free Composio project and read-only photo auth settings first.",
      },
      { status: 503 },
    );
  }
}
