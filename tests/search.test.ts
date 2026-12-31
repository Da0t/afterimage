import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { withoutTimeLimits } from "../convex/lib/question";
import { backend, viewpoint } from "./backend";

/**
 * Stands in for Supermemory, so no test here reaches the network. It answers as
 * the real server 0.0.9 does: it reads a note for a while after accepting it,
 * refuses to delete it until then, and joins new content to an ID in use.
 * tests/search.live.test.ts checks the same things against a real server.
 */
const provider = vi.hoisted(() => {
  type Copy = {
    content: string;
    metadata: Record<string, unknown>;
    readyAt: number;
    status?: "failed";
  };
  return {
    copies: new Map<string, Copy>(),
    calls: [] as string[],
    failing: new Set<string>(),
    /** How long it reads a note before it can be found or deleted. */
    readingMs: 0,
    down: false,
    results: [] as { metadata: Record<string, unknown>; similarity: number }[],
    searches: [] as { space: string; request: Record<string, unknown> }[],
    contents: () =>
      [...provider.copies.values()].map(({ content }) => content).sort(),
  };
});
vi.mock("supermemory", () => {
  class NotFoundError extends Error {}
  const reading = (id: string) =>
    (provider.copies.get(id)?.readyAt ?? 0) > Date.now();
  return {
    NotFoundError,
    Supermemory: class {
      documents = {
        delete: async (_space: string, { ids: [id] }: { ids: string[] }) => {
          provider.calls.push(`delete ${id}`);
          if (provider.failing.has(id)) throw new Error("provider down");
          const error = reading(id)
            ? "Document is still processing"
            : !provider.copies.delete(id) && "Document not found";
          return error
            ? { count: 0, errors: [{ id, error }] }
            : { count: 1, errors: [] };
        },
        get: async (_space: string, id: string) => {
          provider.calls.push(`get ${id}`);
          const copy = provider.copies.get(id);
          if (!copy) throw new NotFoundError();
          return {
            system: {
              status: reading(id) ? "embedding" : (copy.status ?? "done"),
            },
          };
        },
      };
      add = async (
        _space: string,
        {
          id,
          content,
          metadata,
        }: { id: string; content: string; metadata: Record<string, unknown> },
      ) => {
        provider.calls.push(`add ${id}`);
        const before = provider.copies.get(id);
        provider.copies.set(id, {
          content: before ? `${before.content}\n---\n${content}` : content,
          metadata,
          readyAt: Date.now() + provider.readingMs,
        });
        return { id, status: "queued" };
      };
      search = async (space: string, request: Record<string, unknown>) => {
        provider.searches.push({ space, request });
        if (provider.down) throw new Error("provider down: private words");
        return { results: provider.results };
      };
    },
  };
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SUPERMEMORY_API_KEY", "test");
  vi.stubEnv("SUPERMEMORY_FREE_ACCESS_CONFIRMED", "true");
  provider.copies.clear();
  provider.failing.clear();
  provider.calls.length = 0;
  provider.searches.length = 0;
  provider.results = [];
  provider.readingMs = 0;
  provider.down = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function roomWithNotes(...texts: string[]) {
  const t = backend();
  const owner = t.withIdentity({ subject: "owner" });
  const room = await owner.mutation(api.memories.start, {});
  const ids = [];
  for (const text of texts)
    ids.push(
      await owner.mutation(api.memories.save, {
        ...room,
        ...viewpoint,
        text,
        memoryDate: "Unknown",
      }),
    );
  return {
    t,
    owner,
    room,
    ids,
    settle: () => t.finishAllScheduledFunctions(vi.runAllTimers),
    enable: (enabled: boolean) =>
      owner.mutation(api.search.setEnabled, {
        workspaceId: room.workspaceId,
        enabled,
      }),
    state: () =>
      owner.query(api.search.state, { workspaceId: room.workspaceId }),
    tracked: () => t.run((ctx) => ctx.db.query("searchDocs").take(100)),
    jobs: () => t.run((ctx) => ctx.db.query("searchJobs").take(100)),
  };
}

it("keeps working through the queue after a job fails", async () => {
  const { owner, room, ids, enable, settle, state, jobs } = await roomWithNotes(
    "One",
    "Two",
    "Three",
  );
  provider.failing.add(ids[1]);
  await enable(true);
  await settle();
  expect(provider.contents()).toEqual(["Undated\nOne", "Undated\nThree"]);
  expect(await state()).toMatchObject({ blocked: true, pending: false });
  // A failed job waits for someone to retry it, so calls stay bounded.
  expect(provider.calls.filter((call) => call.endsWith(ids[1]))).toHaveLength(
    1,
  );

  provider.failing.clear();
  await owner.mutation(api.search.retry, { workspaceId: room.workspaceId });
  await settle();
  expect(provider.copies.size).toBe(3);
  expect((await jobs()).every((job) => job.status === "done")).toBe(true);
});

it("clears an earlier failure once the same note is indexed", async () => {
  const { owner, ids, enable, settle, state } = await roomWithNotes("One");
  provider.failing.add(ids[0]);
  await enable(true);
  await settle();
  expect((await state()).blocked).toBe(true);
  provider.failing.clear();
  await owner.mutation(api.memories.correct, {
    memoryId: ids[0],
    text: "One, corrected",
    memoryDate: "Unknown",
    expectedRevision: 0,
  });
  await settle();
  expect(provider.contents()).toEqual(["Undated\nOne, corrected"]);
  expect((await state()).blocked).toBe(false);
});

it("drops tracking rows once the provider has removed the note", async () => {
  const { owner, ids, enable, settle, tracked } = await roomWithNotes(
    "One",
    "Two",
  );
  await enable(true);
  await settle();
  expect(await tracked()).toHaveLength(2);

  await owner.mutation(api.memories.remove, { memoryId: ids[0] });
  await settle();
  expect((await tracked()).map((row) => row.memoryId)).toEqual([ids[1]]);

  await enable(false);
  await settle();
  expect(await tracked()).toEqual([]);
  expect(provider.copies.size).toBe(0);
});

it("keeps the tracking row when removal fails, so it can be retried", async () => {
  const { owner, room, ids, enable, settle, tracked } =
    await roomWithNotes("One");
  await enable(true);
  await settle();
  provider.failing.add(ids[0]);
  await enable(false);
  await settle();
  expect(await tracked()).toHaveLength(1);
  provider.failing.clear();
  await owner.mutation(api.search.retry, { workspaceId: room.workspaceId });
  await settle();
  expect(await tracked()).toEqual([]);
  expect(provider.copies.size).toBe(0);
});

it("gives up on a run that never reports back, and ignores it if it does", async () => {
  const { t, room, ids, jobs } = await roomWithNotes("One", "Two");
  await t.run(async (ctx) => {
    await ctx.db.patch("workspaces", room.workspaceId, { searchEnabled: true });
    for (const memoryId of ids)
      await ctx.db.insert("searchJobs", {
        workspaceId: room.workspaceId,
        memoryId,
        status: "queued",
      });
  });
  // Claimed, then lost: nothing calls finish for this run.
  const lost = await t.mutation(internal.search.claim, {
    workspaceId: room.workspaceId,
  });
  expect(
    await t.mutation(internal.search.claim, { workspaceId: room.workspaceId }),
  ).toBeNull();
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  expect((await jobs()).map((job) => job.status)).toEqual(["blocked", "done"]);
  expect(provider.contents()).toEqual(["Undated\nTwo"]);
  await t.mutation(internal.search.finish, {
    jobId: lost!.jobId,
    attempt: lost!.attempt,
    outcome: "indexed",
  });
  expect((await jobs())[0].status).toBe("blocked");
});

it("blocks jobs without calling the provider when no free account is set up", async () => {
  vi.stubEnv("SUPERMEMORY_FREE_ACCESS_CONFIRMED", "");
  const { enable, settle, state } = await roomWithNotes("One", "Two");
  await enable(true);
  await settle();
  expect(provider.calls).toEqual([]);
  expect(await state()).toMatchObject({ blocked: true, pending: false });
});

it("removes a note that is deleted while the provider is still reading it", async () => {
  const { owner, ids, enable, settle, tracked, state } =
    await roomWithNotes("A secret");
  provider.readingMs = 40_000;
  await enable(true);
  await vi.advanceTimersByTimeAsync(100);
  await owner.mutation(api.memories.remove, { memoryId: ids[0] });
  await vi.advanceTimersByTimeAsync(5_000);
  // Refused so far, and the app knows a copy is still out there.
  expect(provider.copies.size).toBe(1);
  expect(await tracked()).toHaveLength(1);
  expect(await state()).toMatchObject({ blocked: false, pending: true });
  await settle();
  expect(provider.copies.size).toBe(0);
  expect(await tracked()).toEqual([]);
  expect(await state()).toMatchObject({ blocked: false, pending: false });
});

it("leaves no trace of the old wording when a note is corrected early", async () => {
  const { owner, ids, enable, settle } = await roomWithNotes("Old wording");
  provider.readingMs = 40_000;
  await enable(true);
  await vi.advanceTimersByTimeAsync(100);
  await owner.mutation(api.memories.correct, {
    memoryId: ids[0],
    text: "New wording",
    memoryDate: "Christmas 1998",
    expectedRevision: 0,
  });
  await settle();
  expect(provider.contents()).toEqual(["Christmas 1998\nNew wording"]);
  expect(provider.copies.get(ids[0])!.metadata.revision).toBe(1);
});

it("lets other notes through while one is being read, and sends each once", async () => {
  const { ids, enable, settle, jobs } = await roomWithNotes("One", "Two");
  provider.readingMs = 20_000;
  await enable(true);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(provider.copies.size).toBe(2);
  await settle();
  for (const id of ids)
    expect(provider.calls.filter((call) => call === `add ${id}`)).toHaveLength(
      1,
    );
  expect((await jobs()).every((job) => job.status === "done")).toBe(true);
});

it("says so when the provider cannot read a note, and sends it again on retry", async () => {
  const { owner, room, ids, enable, settle, state } =
    await roomWithNotes("One");
  provider.readingMs = 1_000;
  await enable(true);
  await vi.advanceTimersByTimeAsync(100);
  provider.copies.get(ids[0])!.status = "failed";
  await settle();
  expect(await state()).toMatchObject({ blocked: true, pending: false });
  await owner.mutation(api.search.retry, { workspaceId: room.workspaceId });
  await settle();
  expect(await state()).toMatchObject({ blocked: false, pending: false });
  expect(provider.contents()).toEqual(["Undated\nOne"]);
});

it("stops asking about a note the provider never finishes", async () => {
  const { enable, settle, state } = await roomWithNotes("One");
  provider.readingMs = 24 * 60 * 60 * 1000;
  await enable(true);
  await settle();
  expect(await state()).toMatchObject({ blocked: true, pending: false });
  expect(provider.calls.filter((call) => call.startsWith("get"))).toHaveLength(
    8,
  );
});

/** A room with one memory in each of two scenes, and search turned on. */
async function twoEras() {
  const base = await roomWithNotes("We opened presents by the window");
  const { t, owner, room } = base;
  const later = await t.run(async (ctx) => {
    const version = (await ctx.db.get("worldVersions", room.versionId))!;
    return await ctx.db.insert("worldVersions", {
      workspaceId: version.workspaceId,
      worldId: version.worldId,
      eraLabel: "Christmas 2015",
    });
  });
  const laterId = await owner.mutation(api.memories.save, {
    workspaceId: room.workspaceId,
    versionId: later,
    ...viewpoint,
    camera: [1, 2, 3],
    text: "The kids unwrapped gifts on the sofa",
    memoryDate: "Christmas 2015",
  });
  await base.enable(true);
  await base.settle();
  const found = (memoryId: string, similarity: number, revision = 0) => ({
    metadata: { memoryId, revision },
    similarity,
  });
  return {
    ...base,
    later,
    laterId,
    found,
    ask: (query = "Where did we open presents?", as = owner) =>
      as.action(api.searchProvider.search, {
        workspaceId: room.workspaceId,
        query,
      }),
  };
}

it("indexes every scene and answers with each memory's own scene and view", async () => {
  const { ids, room, later, laterId, found, ask } = await twoEras();
  expect(provider.copies.size).toBe(2);
  // Two parts of one long note are one result, as close as its closest part.
  provider.results = [
    found(ids[0], 0.4),
    found(laterId, 0.6),
    found(ids[0], 0.5),
  ];
  expect(await ask()).toMatchObject([
    { _id: laterId, versionId: later, camera: [1, 2, 3], score: 0.6 },
    { _id: ids[0], versionId: room.versionId, camera: [5, 3, 6], score: 0.5 },
  ]);
  expect(provider.searches[0]).toMatchObject({
    space: `afterimage_${room.workspaceId}`,
    request: { query: "Where did we open presents?", threshold: 0.3 },
  });
});

it("takes the scene from the memory, never from the provider", async () => {
  const { later, laterId, room, ask } = await twoEras();
  provider.results = [
    {
      metadata: { memoryId: laterId, revision: 0, versionId: room.versionId },
      similarity: 0.7,
    },
  ];
  expect((await ask())[0].versionId).toBe(later);
});

it("drops results that are old, deleted, made up or from another room", async () => {
  const { t, owner, room, ids, laterId, found, ask } = await twoEras();
  const other = t.withIdentity({ subject: "stranger" });
  const theirs = await other.mutation(api.memories.start, {});
  const foreign = await other.mutation(api.memories.save, {
    ...theirs,
    ...viewpoint,
    text: "Not yours",
    memoryDate: "Unknown",
  });
  await owner.mutation(api.memories.correct, {
    memoryId: ids[0],
    text: "We opened presents in the hall",
    memoryDate: "Unknown",
    expectedRevision: 0,
  });
  provider.results = [
    found(foreign, 0.9),
    found("made up", 0.8),
    { metadata: {}, similarity: 0.8 },
    found(ids[0], 0.7, 0),
    found(laterId, 0.6),
  ];
  const results = await ask();
  expect(results.map(({ _id }) => _id)).toEqual([laterId]);

  // On screen, a result goes away as soon as its memory does.
  const hits = [{ memoryId: laterId, revision: 0, score: 0.6 }];
  const showing = { workspaceId: room.workspaceId, hits };
  expect(await owner.query(api.search.found, showing)).toHaveLength(1);
  await owner.mutation(api.memories.remove, { memoryId: laterId });
  expect(await owner.query(api.search.found, showing)).toEqual([]);
  expect(await ask()).toEqual([]);
});

it("fails without the provider's words, and finds words without the provider", async () => {
  const { owner, room, ids, laterId, ask } = await twoEras();
  provider.down = true;
  await expect(ask()).rejects.toThrow();
  const all = await owner.query(api.search.notes, {
    workspaceId: room.workspaceId,
  });
  expect(all.map(({ _id }) => _id).sort()).toEqual([ids[0], laterId].sort());
});

it("answers nobody outside the room, and nobody while it is off", async () => {
  const { t, owner, room, enable, ask } = await twoEras();
  const stranger = t.withIdentity({ subject: "stranger" });
  const { workspaceId } = room;
  await expect(ask("presents", stranger)).rejects.toThrow("Room unavailable");
  await expect(
    stranger.query(api.search.notes, { workspaceId }),
  ).rejects.toThrow("Room unavailable");
  await expect(
    stranger.query(api.search.found, { workspaceId, hits: [] }),
  ).rejects.toThrow("Room unavailable");
  await enable(false);
  await expect(ask()).rejects.toThrow("Search is not enabled");
  await expect(
    owner.query(api.search.notes, { workspaceId }),
  ).resolves.toHaveLength(2);
  expect(provider.searches).toEqual([]);
});

it.each([
  ["Where did we open presents in 2015?", "Where did we open presents? (2015)"],
  ["What broke before June 2003?", "What broke? (2003)"],
  ["the party on June 5th, 2015", "the party (2015)"],
  ["the party of 2015-06-05", "the party (2015)"],
  ["6/5/2015", "(2015)"],
  ["in the summer of 2001", "in the summer (2001)"],
  ["Where did we eat last summer?", "Where did we eat?"],
  ["Where did grandma sit?", "Where did grandma sit?"],
  ["the last chair, 4 legs", "the last chair, 4 legs"],
])("asks the provider %j without a time limit", (question, sent) => {
  expect(withoutTimeLimits(question)).toBe(sent);
});
