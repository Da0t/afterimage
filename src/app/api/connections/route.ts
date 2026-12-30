import { connectionDefinitions } from "@/lib/connections";
import { refusal, signedInUser } from "@/server/authorized-room";
export async function GET() {
  try {
    await signedInUser();
  } catch (error) {
    const refused = refusal(error);
    if (refused) return refused;
    throw error;
  }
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
