"use node";
import { action, internalAction, env } from "./_generated/server";
import { internal } from "./_generated/api";
import { v, ConvexError } from "convex/values";
import { Supermemory, NotFoundError } from "supermemory";
import type { Doc } from "./_generated/dataModel";
import type { Found } from "./search";
import { withoutTimeLimits } from "./lib/question";
import { MOST_HITS } from "./searchQueue";

/** Below this, a note has nothing to do with the question. The provider's default. */
const LEAST_SIMILAR = 0.3;

function client() {
  if (
    env.SUPERMEMORY_FREE_ACCESS_CONFIRMED !== "true" ||
    !env.SUPERMEMORY_API_KEY
  )
    throw new ConvexError("Free search account is not configured");
  return new Supermemory({
    apiKey: env.SUPERMEMORY_API_KEY,
    maxRetries: 0,
    timeoutInSeconds: 15,
  });
}

/**
 * Removes a copy. The provider answers 200 even when it refuses, and refuses
 * while it is still reading the note, so the answer has to be read.
 */
async function removeCopy(api: Supermemory, namespace: string, id: string) {
  const { errors } = await api.documents.delete(namespace, { ids: [id] });
  const refusal = errors.find((error) => error.id === id)?.error;
  if (!refusal || /not found/i.test(refusal)) return "gone";
  if (/processing/i.test(refusal)) return "busy";
  throw new Error("The copy was not removed");
}

/** How far the provider is with a copy it accepted. */
async function readingOf(api: Supermemory, namespace: string, id: string) {
  try {
    const { system } = await api.documents.get(namespace, id);
    if (system.status === "done") return "indexed";
    return system.status === "failed" ? "failed" : "waiting";
  } catch (error) {
    if (error instanceof NotFoundError) return "failed";
    throw error;
  }
}

/**
 * The date counts too, so "Christmas" finds what happened at Christmas. There is
 * always a first line, because the provider opens content that is only a link.
 */
const contentOf = ({ memoryDate, text }: Doc<"memories">) =>
  `${memoryDate === "Unknown" ? "Undated" : memoryDate}\n${text}`;

export const sync = internalAction({
  args: { workspaceId: v.id("workspaces") },
  handler: async (ctx, { workspaceId }): Promise<void> => {
    const job = await ctx.runMutation(internal.search.claim, { workspaceId });
    if (!job) return;
    const { jobId, attempt, memoryId, note, sent } = job;
    let outcome: "indexed" | "removed" | "waiting" | "failed" = "failed";
    let sentRevision: number | undefined;
    try {
      const api = client(),
        namespace = `afterimage_${workspaceId}`;
      if (sent) outcome = await readingOf(api, namespace, memoryId);
      // Adding to an ID in use would keep the old wording next to the new one.
      else if ((await removeCopy(api, namespace, memoryId)) === "busy")
        outcome = "waiting";
      else if (!note) outcome = "removed";
      else {
        await api.add(namespace, {
          id: memoryId,
          content: contentOf(note),
          metadata: { memoryId, revision: note.revision ?? 0 },
          // For search only. The other kind has AI write its own facts from it.
          taskType: "superrag",
        });
        sentRevision = note.revision ?? 0;
        outcome = "waiting";
      }
    } catch {
      /* Provider errors may include private content: do not log them. */
    }
    await ctx.runMutation(internal.search.finish, {
      jobId,
      attempt,
      outcome,
      sentRevision,
    });
  },
});

type Hit = { memoryId: string; revision: number; score: number };
/** The closest memories in every scene of the room, best first. */
export const search = action({
  args: { workspaceId: v.id("workspaces"), query: v.string() },
  handler: async (ctx, { workspaceId, query }): Promise<Found[]> => {
    await ctx.runQuery(internal.search.allowed, { workspaceId });
    if (!query.trim() || query.length > 500)
      throw new ConvexError("Enter a search under 500 characters");
    const { results } = await client().search(`afterimage_${workspaceId}`, {
      query: withoutTimeLimits(query) || query,
      // Long notes are stored in parts, and each part is a result of its own.
      limit: MOST_HITS * 2,
      searchMode: "chunks",
      threshold: LEAST_SIMILAR,
    });
    const best = new Map<string, Hit>();
    for (const { metadata, similarity } of results) {
      const { memoryId, revision } = metadata;
      if (typeof memoryId !== "string" || typeof revision !== "number")
        continue;
      if (similarity > (best.get(memoryId)?.score ?? 0))
        best.set(memoryId, { memoryId, revision, score: similarity });
    }
    // Access and wording can change while the provider answers.
    return await ctx.runQuery(internal.search.check, {
      workspaceId,
      hits: [...best.values()]
        .sort((a, b) => b.score - a.score)
        .slice(0, MOST_HITS),
    });
  },
});
