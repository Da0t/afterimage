import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import schema from "../convex/schema";
import { hashToken } from "../convex/shares";
import { backend, viewpoint } from "./backend";

/** Stand-ins for Supermemory and AssemblyAI, so nothing here uses the network. */
const provider = vi.hoisted(() => ({
  copies: new Set<string>(),
  transcripts: new Set<string>(),
  failures: 0,
}));
vi.mock("supermemory", () => ({
  NotFoundError: class extends Error {},
  Supermemory: class {
    documents = {
      delete: async (_: string, { ids: [id] }: { ids: string[] }) => {
        if (provider.failures-- > 0) throw new Error("provider down");
        return provider.copies.delete(id)
          ? { count: 1, errors: [] }
          : { count: 0, errors: [{ id, error: "Document not found" }] };
      },
      get: async () => ({ system: { status: "done" } }),
    };
    add = async (_: string, { id }: { id: string }) =>
      void provider.copies.add(id);
  },
}));
vi.mock("assemblyai", () => ({
  AssemblyAI: class {
    transcripts = {
      delete: async (id: string) => {
        if (provider.failures-- > 0) throw new Error("still processing");
        provider.transcripts.delete(id);
      },
    };
  },
}));

beforeEach(() => {
  vi.useFakeTimers();
  provider.copies.clear();
  provider.transcripts.clear();
  provider.failures = 0;
  for (const name of ["SUPERMEMORY", "ASSEMBLYAI"]) {
    vi.stubEnv(`${name}_API_KEY`, "test");
    vi.stubEnv(`${name}_FREE_ACCESS_CONFIRMED`, "true");
  }
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const TOKEN = "t".repeat(43);
const INVITE = "for-tom";

/**
 * A room with two scenes. The second one, made by Ana, holds something from
 * everyone in every table that can point at a scene.
 */
async function family(memories = 3) {
  const t = backend();
  const as = (subject: string) => t.withIdentity({ subject });
  const room = await as("rosa").mutation(api.memories.start, {});
  const { workspaceId } = room;
  const settle = () => t.finishAllScheduledFunctions(vi.runAllTimers);
  const made = await t.run(async (ctx) => {
    for (const [subject, role] of [
      ["ana", "editor"],
      ["leo", "viewer"],
    ] as const)
      await ctx.db.insert("memberships", { workspaceId, subject, role });
    const store = () => ctx.storage.store(new Blob([String(Math.random())]));
    const asset = async (kind: "photo" | "scene", more = {}) =>
      await ctx.db.insert("assets", {
        workspaceId,
        storageId: await store(),
        kind,
        contentType: "x",
        sizeBytes: 1,
        sha256: String(Math.random()),
        uploadedBy: "ana",
        provenance: "original",
        state: "ready",
        ...more,
      });
    const photo = await asset("photo"),
      behind = await asset("photo");
    const world = (await ctx.db.query("worlds").first())!;
    const versionId = await ctx.db.insert("worldVersions", {
      workspaceId,
      worldId: world._id,
      eraLabel: "1998",
      sceneAssetId: await asset("scene", { parentAssetIds: [photo] }),
      createdBy: "ana",
    });
    await ctx.db.insert("recordings", {
      workspaceId,
      versionId,
      author: "ana",
      storageId: await store(),
      mime: "audio/wav",
      name: "a.wav",
      status: "ready",
      providerId: "transcript",
    });
    const sent = {
      workspaceId,
      versionId,
      senderSubject: "phone",
      assetIds: [],
      reviewState: "pending" as const,
      status: "pending" as const,
      originalText: "hello",
    };
    await ctx.db.insert("contributions", { ...sent, externalEventId: "1" });
    await ctx.db.insert("photonPairs", {
      workspaceId,
      versionId,
      senderHash: "phone",
      active: true,
    });
    await ctx.db.insert("photonCodes", {
      workspaceId,
      versionId,
      codeHash: "code",
      expiresAt: Date.now() + 1e6,
      owner: "rosa",
      used: false,
    });
    await ctx.db.insert("generationJobs", {
      workspaceId,
      kind: "capture-review",
      status: "ready",
      inputFingerprint: "1",
      inputAssetIds: [],
      attempts: 1,
      requestedBy: "ana",
    });
    return { versionId, behind };
  });
  provider.transcripts.add("transcript");
  const { versionId } = made;
  const scene = { workspaceId, versionId };
  await as("rosa").mutation(api.search.setEnabled, {
    workspaceId,
    enabled: true,
  });
  const notes: Id<"memories">[] = [];
  for (let i = 0; i < memories; i++)
    notes.push(
      await as("ana").mutation(api.memories.save, {
        ...scene,
        ...viewpoint,
        text: `Ana ${i}`,
        memoryDate: "1998",
        photoAssetIds: i ? [] : [made.behind],
      }),
    );
  await as("rosa").mutation(api.memories.tellDifferently, {
    memoryId: notes[0],
    text: "Rosa",
    memoryDate: "1998",
    photoAssetIds: [],
  });
  await as("rosa").mutation(api.corrections.suggest, {
    memoryId: notes[1],
    text: "Better",
    memoryDate: "1998",
    photoAssetIds: [made.behind],
    expectedRevision: 0,
  });
  await as("rosa").mutation(api.memories.save, {
    ...room,
    ...viewpoint,
    text: "In the other scene",
    memoryDate: "2024",
  });
  await as("rosa").mutation(api.shares.create, {
    ...scene,
    tokenHash: await hashToken(TOKEN),
  });
  await as("rosa").mutation(api.invitations.create, {
    workspaceId,
    role: "editor",
    tokenHash: await hashToken(INVITE),
  });
  // Lets the search copies settle without reaching the link's expiry.
  for (let i = 0; i < 40 + memories * 3; i++) {
    vi.advanceTimersByTime(3000);
    await t.finishInProgressScheduledFunctions();
  }
  expect(provider.copies.size).toBe(memories + 2);
  /** Every row that belongs to a room, by table, and every stored file. */
  const left = (id: string = workspaceId) =>
    t.run(async (ctx) => {
      const found: Record<string, number> = {};
      for (const table of Object.keys(
        schema.tables,
      ) as (keyof typeof schema.tables)[]) {
        const rows = (await ctx.db.query(table).collect()).filter((row) =>
          JSON.stringify(row).includes(id),
        );
        if (rows.length) found[table] = rows.length;
      }
      const files = await ctx.db.system.query("_storage").collect();
      return files.length ? { ...found, files: files.length } : found;
    });
  return { t, as, room, scene, workspaceId, versionId, settle, left };
}

describe("deleting a room", () => {
  it("is only for its owner", async () => {
    const { t, as, workspaceId, left } = await family();
    const before = await left();
    for (const [who, answer] of [
      [as("ana"), "Owner permission required"],
      [as("leo"), "Owner permission required"],
      [as("stranger"), "Room unavailable"],
      [t, "Sign in required"],
    ] as const)
      await expect(
        who.mutation(api.workspaces.remove, { workspaceId }),
      ).rejects.toThrow(answer);
    expect(await left()).toEqual(before);
  });

  it("says what would be lost", async () => {
    const { as, t, workspaceId, scene } = await family();
    expect(
      await as("rosa").query(api.erase.contents, { workspaceId }),
    ).toMatchObject({
      scenes: 2,
      memories: 5,
      byOthers: 3,
      recordings: 1,
      messages: 1,
      otherPeople: 2,
    });
    expect(await as("rosa").query(api.erase.contents, scene)).toMatchObject({
      memories: 4,
      byOthers: 3,
    });
    await expect(
      as("stranger").query(api.erase.contents, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
    await expect(t.query(api.erase.contents, { workspaceId })).rejects.toThrow(
      "Sign in",
    );
  });

  it("closes it at once for members, links and phones", async () => {
    const { t, as, workspaceId, scene } = await family();
    await as("rosa").mutation(api.workspaces.remove, { workspaceId });
    // Nothing scheduled has run yet.
    for (const person of ["rosa", "ana", "leo"]) {
      expect(await as(person).query(api.workspaces.mine, {})).toEqual([]);
      await expect(
        as(person).query(api.memories.list, scene),
      ).rejects.toThrow("Room unavailable");
    }
    expect(await t.query(api.shares.open, { token: TOKEN })).toBeNull();
    expect(
      await t.query(api.invitations.preview, { token: INVITE }),
    ).toMatchObject({ status: "unknown" });
    await expect(
      as("tom").mutation(api.invitations.accept, {
        token: INVITE,
        name: "Tom",
      }),
    ).rejects.toThrow("never existed");
    await t.mutation(internal.photon.receive, {
      eventHash: "late",
      senderHash: "phone",
      text: "Too late",
      sentAt: "now",
    });
    expect(
      await t.run((ctx) => ctx.db.query("contributions").collect()),
    ).toHaveLength(1);
  });

  it("erases everything in it, whoever added it, and nothing else", async () => {
    // More than one part's worth.
    const { as, t, workspaceId, settle, left } = await family(60);
    const other = await as("max").mutation(api.memories.start, {});
    await as("max").mutation(api.memories.save, {
      ...other,
      ...viewpoint,
      text: "Mine",
      memoryDate: "2001",
    });
    const theirs = await left(other.workspaceId);
    delete (theirs as { files?: number }).files;
    await as("rosa").mutation(api.workspaces.remove, { workspaceId });
    await settle();
    expect(await left()).toEqual({});
    expect(provider.copies.size).toBe(0);
    expect(provider.transcripts.size).toBe(0);
    expect(await left(other.workspaceId)).toEqual(theirs);
    // The owner can start over.
    const fresh = await as("rosa").mutation(api.memories.start, {});
    expect(fresh.workspaceId).not.toBe(workspaceId);
    expect(await t.run((ctx) => ctx.db.query("workspaces").collect())).toHaveLength(2);
  });

  it("keeps trying while search and transcription are unreachable", async () => {
    const { as, workspaceId, settle, left } = await family();
    provider.failures = 8;
    await as("rosa").mutation(api.workspaces.remove, { workspaceId });
    await settle();
    expect(provider.copies.size).toBe(0);
    expect(provider.transcripts.size).toBe(0);
    expect(await left()).toEqual({});
  });
});

describe("deleting a scene", () => {
  it("takes other people's memories along, for the owner only", async () => {
    const { t, as, room, scene, versionId, settle, left } = await family(12);
    const canRemove = async (who: string) =>
      (
        await as(who).query(api.worlds.versions, {
          workspaceId: scene.workspaceId,
        })
      ).find(({ _id }) => _id === versionId)!.canRemove;
    expect(await canRemove("rosa")).toBe(true);
    // Ana made the scene, but Rosa wrote in it too.
    expect(await canRemove("ana")).toBe(false);
    await expect(
      as("ana").mutation(api.worlds.removeVersion, scene),
    ).rejects.toThrow("only the owner");
    await expect(
      as("leo").mutation(api.worlds.removeVersion, scene),
    ).rejects.toThrow("Editing permission");

    await as("rosa").mutation(api.worlds.removeVersion, scene);
    expect(await t.query(api.shares.open, { token: TOKEN })).toBeNull();
    await settle();
    // The record of changes still says who deleted what, without the words.
    const { activity, ...rest } = await left(versionId);
    expect(activity).toBeGreaterThan(0);
    expect(rest).toEqual({});
    const kept = await left();
    expect(kept).toMatchObject({ memories: 1, worldVersions: 1, memberships: 3 });
    expect(kept).not.toHaveProperty("evidence");
    expect(kept).not.toHaveProperty("corrections");
    expect(kept).not.toHaveProperty("assets");
    expect(kept).not.toHaveProperty("files");
    expect(provider.copies.size).toBe(1);
    expect(provider.transcripts.size).toBe(0);
    expect(await as("leo").query(api.memories.list, room)).toHaveLength(1);
  });

  it("lets editors remove a scene of their own that is still empty", async () => {
    const { as, t, scene, settle } = await family();
    const versionId = await t.run(async (ctx) =>
      ctx.db.insert("worldVersions", {
        workspaceId: scene.workspaceId,
        worldId: (await ctx.db.query("worlds").first())!._id,
        eraLabel: "2010",
        createdBy: "ana",
      }),
    );
    await as("ana").mutation(api.worlds.removeVersion, { ...scene, versionId });
    await settle();
    expect(
      await t.run((ctx) => ctx.db.get("worldVersions", versionId)),
    ).toBeNull();
    expect(await as("ana").query(api.memories.list, scene)).toHaveLength(4);
  });
});
