import { afterAll, beforeAll, expect, it, vi } from "vitest";
import type { SupermemoryOptions } from "supermemory";
import { api } from "../convex/_generated/api";
import { byMeaning } from "../src/components/memories/answer";
import { backend, viewpoint } from "./backend";

/**
 * Runs the search code against a real Supermemory server, with invented
 * memories. Only `pnpm check:search` runs it. It uses the key in .env.local, or
 * a server of your own when SUPERMEMORY_URL is set. See docs/ENVIRONMENT.md.
 */
const live = process.env.SUPERMEMORY_LIVE === "1";
if (live)
  try {
    process.loadEnvFile(".env.local");
  } catch {
    // The variables can also come from the shell.
  }

const run = vi.hoisted(() => `check-${Date.now()}`);
vi.mock("supermemory", async (load) => {
  const real = await load<typeof import("supermemory")>();
  return {
    ...real,
    Supermemory: class extends real.Supermemory {
      constructor(options: SupermemoryOptions) {
        super({
          ...options,
          baseUrl: process.env.SUPERMEMORY_URL || undefined,
          // Simulated workspace IDs repeat and hold a sign that names may not.
          fetch: (url, init) =>
            fetch(
              String(url).replace(/afterimage_[^/?]+/, `afterimage_${run}`),
              init,
            ),
        });
      }
    },
  };
});

// The limits fit the hosted service. A small open model scores far lower.
vi.mock("../convex/lib/question", async (load) => ({
  ...(await load<typeof import("../convex/lib/question")>()),
  ...(process.env.SUPERMEMORY_URL && {
    SIMILARITY: { least: 0.3, clearLead: 0.1 },
  }),
}));

const memories = {
  presents1998: [
    "Christmas 1998",
    "Every Christmas morning we tore the wrapping paper off on the rug by the window.",
  ],
  grandma: [
    "Around 1994",
    "Grandma shelled peas in this chair with the radio on. Nobody else was allowed to sit in it.",
  ],
  pipe: [
    "2010",
    "The pipe burst above this corner and we caught the water in salad bowls.",
  ],
  presents2015: [
    "Christmas 2015",
    "The kids unwrapped their gifts on the new sofa while Dad filmed it.",
  ],
} as const;
type Name = keyof typeof memories;

/** Each with the memories that answer it. The last three have no answer. */
const questions: [string, Name[]][] = [
  ["Where did we open presents?", ["presents1998", "presents2015"]],
  ["Where did grandma like to sit?", ["grandma"]],
  ["When was there a flood?", ["pipe"]],
  ["What is the wifi password?", []],
  ["Who won the football game?", []],
  ["Where did we bury the treasure?", []],
];

const report: string[] = [];

(live ? it : it.skip)(
  "finds a real indexed note in its scene, and forgets it",
  { timeout: 300_000 },
  async () => {
    const t = backend();
    const owner = t.withIdentity({ subject: "owner" });
    const room = await owner.mutation(api.memories.start, {});
    const { workspaceId } = room;
    const later = await t.run(async (ctx) => {
      const { worldId } = (await ctx.db.get("worldVersions", room.versionId))!;
      return await ctx.db.insert("worldVersions", {
        workspaceId,
        worldId,
        eraLabel: "2015",
      });
    });
    const save = (name: Name) =>
      owner.mutation(api.memories.save, {
        workspaceId,
        versionId: name === "presents2015" ? later : room.versionId,
        ...viewpoint,
        memoryDate: memories[name][0],
        text: memories[name][1],
      });
    const ids = {} as Record<Name, Awaited<ReturnType<typeof save>>>;
    for (const name of Object.keys(memories) as Name[])
      ids[name] = await save(name);

    /** Waits until the app has nothing left to do and tracks this many copies. */
    const settled = (copies: number) =>
      expect
        .poll(
          async () => ({
            ...(await owner.query(api.search.state, { workspaceId })),
            copies: (await t.run((ctx) => ctx.db.query("searchDocs").take(50)))
              .length,
          }),
          { timeout: 120_000, interval: 250 },
        )
        .toMatchObject({ pending: false, blocked: false, copies });
    const ask = async (question: string) => {
      const answer = byMeaning(
        await owner.action(api.searchProvider.search, {
          workspaceId,
          query: question,
        }),
        question,
      );
      report.push(
        `${question} ${answer.clear ? "goes to" : "offers"}: ${
          answer.notes
            .map((note) => `${note.score.toFixed(2)} ${note.memoryDate}`)
            .join(", ") || "nothing"
        }`,
      );
      return { ...answer, ids: answer.notes.map(({ _id }) => _id) };
    };

    await owner.mutation(api.search.setEnabled, { workspaceId, enabled: true });
    await settled(4);

    const { Supermemory } = await import("supermemory");
    const server = new Supermemory({ apiKey: process.env.SUPERMEMORY_API_KEY });
    for (const [query, answers] of questions) {
      const { results } = await server.search("afterimage_x", {
        query,
        limit: 20,
        searchMode: "chunks",
        threshold: 0,
      });
      const scores = (Object.keys(ids) as Name[]).map((name) => {
        const own = results.filter(
          ({ metadata }) => metadata.memoryId === ids[name],
        );
        const best = Math.max(...own.map(({ similarity }) => similarity));
        const score = own.length ? best.toFixed(3) : "none";
        return `${name} ${score}${answers.includes(name) ? " (right)" : ""}`;
      });
      report.push(`Scores for "${query}" ${scores.join(", ")}`);
    }

    const presents = await ask("Where did we open presents?");
    expect(presents.ids.slice(0, 2).sort()).toEqual(
      [ids.presents1998, ids.presents2015].sort(),
    );
    const dated = await ask("Where did we open presents in 2015?");
    expect(dated.notes[0]).toMatchObject({
      _id: ids.presents2015,
      versionId: later,
    });
    const chair = await ask("Where did grandma like to sit?");
    expect(chair.notes[0]).toMatchObject({
      _id: ids.grandma,
      versionId: room.versionId,
    });
    await ask("What is the wifi password?");

    // Both of these reach the server while it may still be reading the note.
    await owner.mutation(api.memories.correct, {
      memoryId: ids.grandma,
      text: "Grandpa fixed watches at this table.",
      memoryDate: "Around 1994",
      expectedRevision: 0,
    });
    const brief = await save("pipe");
    await owner.mutation(api.memories.remove, { memoryId: brief });
    await owner.mutation(api.memories.remove, { memoryId: ids.presents1998 });
    await settled(3);
    const gone = await ask("Where did we open presents in 1998?");
    expect(gone.ids).not.toContain(ids.presents1998);
    expect(gone.clear).toBe(false);
    expect((await ask("Who fixed watches?")).ids[0]).toBe(ids.grandma);

    const held = async () => {
      const { documents } = await server.list("afterimage_x", "documents", {
        limit: 50,
      });
      return (documents ?? []).map(({ id }) => id).sort();
    };
    expect(await held()).toEqual(
      [ids.grandma, ids.pipe, ids.presents2015].sort(),
    );
    const { content } = await server.documents.get("afterimage_x", ids.grandma);
    expect(content).toBe("Around 1994\nGrandpa fixed watches at this table.");

    await owner.mutation(api.search.setEnabled, {
      workspaceId,
      enabled: false,
    });
    await settled(0);
    expect(await held()).toEqual([]);
  },
);

beforeAll(() => {
  if (live && process.env.SUPERMEMORY_FREE_ACCESS_CONFIRMED !== "true")
    throw new Error(
      "Set SUPERMEMORY_FREE_ACCESS_CONFIRMED=true once you know the account is free.",
    );
});
afterAll(async () => {
  if (!live) return;
  console.log(report.join("\n"));
  const { Supermemory } = await import("supermemory");
  await new Supermemory({ apiKey: process.env.SUPERMEMORY_API_KEY }).namespaces
    .delete("afterimage_x")
    .catch(() => {});
});
