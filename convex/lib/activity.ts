import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

/** Everything the record of changes can say. The words are in the interface. */
export type Action =
  | "added"
  | "corrected"
  | "deleted"
  | "told differently"
  | "photo added"
  | "photo removed"
  | "correction suggested"
  | "correction taken back"
  | "correction accepted"
  | "correction declined";

/** Notes who did what to a memory. Call it in the mutation that does it. */
export async function record(
  ctx: MutationCtx,
  actor: string,
  action: Action,
  memory: Pick<Doc<"memories">, "_id" | "workspaceId" | "versionId">,
  /** The other person involved. Left out when it is the actor. */
  about?: string,
) {
  await ctx.db.insert("activity", {
    workspaceId: memory.workspaceId,
    actor,
    action,
    about: about === actor ? undefined : about,
    memoryId: memory._id,
    versionId: memory.versionId,
  });
}
