import "server-only";
import { Supermemory } from "supermemory";
import { freeAccess } from "./free-access";
function client() {
  return new Supermemory({
    apiKey: freeAccess("SUPERMEMORY", "SUPERMEMORY_API_KEY"),
    maxRetries: 0,
    timeoutInSeconds: 15,
  });
}
function namespace(workspaceId: string) {
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(workspaceId))
    throw new Error("Invalid workspace");
  return `afterimage_${workspaceId}`;
}
/** Not exposed to clients. Recheck membership and source revisions before returning results. */
export async function indexApprovedMemory(
  workspaceId: string,
  memory: { id: string; text: string; revision: number; versionId: string },
) {
  return await client().add(namespace(workspaceId), {
    id: memory.id,
    content: memory.text,
    metadata: {
      memoryId: memory.id,
      versionId: memory.versionId,
      revision: memory.revision,
    },
    dreaming: "instant",
  });
}
export async function searchApprovedMemories(
  workspaceId: string,
  query: string,
) {
  if (!query.trim() || query.length > 500) throw new Error("Invalid search");
  return await client().search(namespace(workspaceId), {
    query,
    limit: 10,
    searchMode: "chunks",
  });
}
