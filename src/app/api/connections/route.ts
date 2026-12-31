import { connectionDefinitions } from "@/lib/connections";
import { refusal, signedInUser } from "@/server/authorized-room";
import { fetchQuery } from "convex/nextjs";
import { api } from "../../../../convex/_generated/api";
export async function GET() {
  try {
    const { accessToken } = await signedInUser();
    const cloud = await fetchQuery(api.cloud.configuration, {}, { token: accessToken });
    return Response.json(connectionDefinitions.map((item) => ({
      ...item,
      configured: item.name === "Composio" ? cloud.configured :
        item.keys.length > 0 && item.keys.every((key) => !!process.env[key]),
      enabled: item.name === "Composio" ? cloud.enabled :
        !!item.flag && process.env[item.flag] === "true",
    })), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return refusal(error) ?? Response.json({ error: "Connection status unavailable." }, { status: 503 });
  }
}
