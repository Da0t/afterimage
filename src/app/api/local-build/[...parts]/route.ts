import { NextRequest } from "next/server";
import { handleLocalBuild } from "@/server/local-build/http";
async function handle(request: NextRequest, context: { params: Promise<{ parts: string[] }> }) {
  return handleLocalBuild(request, (await context.params).parts);
}
export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
