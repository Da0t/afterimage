import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { backend, viewpoint } from "./backend";

// Stands in for Supermemory. No test here reaches the network.
const provider = vi.hoisted(() => ({
  copies: new Map<string, string>(),
  calls: [] as string[],
  failing: new Set<string>(),
}));
vi.mock("supermemory", () => ({
  Supermemory: class {
    documents = {
      delete: async (_space: string, { ids: [id] }: { ids: string[] }) => {
        provider.calls.push(`delete ${id}`);
        if (provider.failing.has(id)) throw new Error("provider down");
        if (!provider.copies.delete(id))
          throw Object.assign(new Error("missing"), { statusCode: 404 });
      },
    };
    add = async (
      _space: string,
      { id, content }: { id: string; content: string },
    ) => {
      provider.calls.push(`add ${id}`);
      provider.copies.set(id, content);
    };
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv("SUPERMEMORY_API_KEY", "test");
  vi.stubEnv("SUPERMEMORY_FREE_ACCESS_CONFIRMED", "true");
  provider.copies.clear();
  provider.failing.clear();
  provider.calls.length = 0;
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
      owner.mutation(api.search.setEnabled, { ...room, enabled }),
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
  expect([...provider.copies.values()].sort()).toEqual(["One", "Three"]);
  expect(await state()).toMatchObject({ blocked: true, pending: false });
  // A failed job waits for someone to retry it, so calls stay bounded.
  expect(provider.calls.filter((call) => call.endsWith(ids[1]))).toHaveLength(1);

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
  expect(provider.copies.get(ids[0])).toBe("One, corrected");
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
  expect([...provider.copies.values()]).toEqual(["Two"]);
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
