import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { sha256 } from "../convex/lib/files";
import { backend, viewpoint } from "./backend";

type Photo = Id<"assets">;
type Memory = Id<"memories">;

/**
 * Rosa owns a room. Ana and Tom can add memories, Leo can only look, and Max
 * has a room of his own. Ana wrote the memory the tests are about.
 */
async function family() {
  const t = backend();
  const as = (subject: string) => t.withIdentity({ subject });
  const room = await as("rosa").mutation(api.memories.start, {});
  const { workspaceId } = room;
  const roles = { ana: "editor", tom: "editor", leo: "viewer" } as const;
  for (const [subject, role] of Object.entries(roles))
    await t.run((ctx) =>
      ctx.db.insert("memberships", { workspaceId, subject, role }),
    );
  await as("max").mutation(api.memories.start, {});
  for (const subject of ["rosa", "ana", "tom", "leo", "max"])
    await as(subject).mutation(api.members.rename, {
      name: subject[0].toUpperCase() + subject.slice(1),
    });
  const write = (subject: string, text: string, photoAssetIds: Photo[] = []) =>
    as(subject).mutation(api.memories.save, {
      ...room,
      ...viewpoint,
      text,
      memoryDate: "1998",
      photoAssetIds,
    });
  /** Different seeds make different photos. */
  const photo = async (subject: string, seed: number, name = "photo.jpg") => {
    const body = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed, 9]);
    const params = new URLSearchParams({
      workspaceId,
      kind: "photo",
      sizeBytes: String(body.byteLength),
      sha256: await sha256(body),
      name,
    });
    const response = await as(subject).fetch(`/assets?${params}`, {
      method: "POST",
      body,
    });
    return ((await response.json()) as { assetId: Photo }).assetId;
  };
  const read = async (subject: string, memoryId: Memory) =>
    (await as(subject).query(api.memories.detail, { memoryId }))!;
  const list = () => as("leo").query(api.memories.list, room);
  const suggest = (subject: string, memoryId: Memory, changes = {}) =>
    as(subject).mutation(api.corrections.suggest, {
      memoryId,
      text: "It was the blue chair.",
      memoryDate: "1997",
      photoAssetIds: [],
      expectedRevision: 0,
      ...changes,
    });
  const review = (
    subject: string,
    correctionId: Id<"corrections">,
    accept: boolean,
    expectedRevision = 0,
  ) =>
    as(subject).mutation(api.corrections.review, {
      correctionId,
      accept,
      expectedRevision,
    });
  const differently = (subject: string, memoryId: Memory, text: string) =>
    as(subject).mutation(api.memories.tellDifferently, {
      memoryId,
      text,
      memoryDate: "1999",
      photoAssetIds: [],
    });
  const changes = async (subject = "leo") =>
    (await as(subject).query(api.activity.list, { workspaceId })).map(
      ({ actor, action, about }) =>
        [actor.name, action, about?.name].filter(Boolean).join(" "),
    );
  /** How many photos are really stored. Each must belong to one asset. */
  const stored = () =>
    t.run(async (ctx) => {
      const assets = await ctx.db.query("assets").collect();
      const files = await ctx.db.system.query("_storage").collect();
      expect(assets.map((asset) => asset.storageId).sort()).toEqual(
        files.map((file) => file._id).sort(),
      );
      return assets.length;
    });
  const memoryId = await write("ana", "It was the red chair.");
  return {
    t,
    as,
    room,
    workspaceId,
    memoryId,
    write,
    photo,
    read,
    list,
    suggest,
    review,
    differently,
    changes,
    stored,
  };
}

// Uploads schedule a cleanup a day ahead, which must not outlive a test.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("suggested corrections", () => {
  it("changes nothing until the owner accepts, then names both people", async () => {
    const { suggest, review, read, list, memoryId } = await family();
    const correctionId = await suggest("tom", memoryId);
    expect((await list())[0]).toMatchObject({ text: "It was the red chair." });
    expect((await read("leo", memoryId)).suggestions).toMatchObject([
      {
        text: "It was the blue chair.",
        by: { name: "Tom", you: false },
        declinedBy: null,
        outdated: false,
      },
    ]);

    await review("rosa", correctionId, true);
    expect((await list())[0]).toMatchObject({
      text: "It was the blue chair.",
      memoryDate: "1997",
      authorName: "Ana",
      revision: 1,
    });
    const detail = await read("leo", memoryId);
    expect(detail.suggestions).toEqual([]);
    expect(detail.author.name).toBe("Ana");
    expect(detail.wordings).toMatchObject([
      {
        text: "It was the red chair.",
        memoryDate: "1998",
        by: { name: "Ana" },
        acceptedBy: null,
      },
      {
        text: "It was the blue chair.",
        memoryDate: "1997",
        by: { name: "Tom" },
        acceptedBy: { name: "Rosa" },
      },
    ]);
  });

  it("keeps the memory and the suggestion when it is declined", async () => {
    const { suggest, review, read, list, memoryId } = await family();
    const correctionId = await suggest("tom", memoryId);
    // The author may answer too, because these are their words.
    await review("ana", correctionId, false);
    expect((await list())[0]).toMatchObject({
      text: "It was the red chair.",
      memoryDate: "1998",
    });
    const { suggestions, wordings, can } = await read("tom", memoryId);
    expect(wordings).toHaveLength(1);
    expect(suggestions).toMatchObject([
      { by: { name: "Tom", you: true }, declinedBy: { name: "Ana" } },
    ]);
    expect(can).toMatchObject({ suggest: true, tellDifferently: true });
    await expect(review("rosa", correctionId, true)).rejects.toThrow(
      "already answered",
    );
  });

  it("lets nobody else decide, and nobody reword another person's memory", async () => {
    const { t, as, suggest, review, memoryId } = await family();
    const correctionId = await suggest("tom", memoryId);
    await expect(review("tom", correctionId, true)).rejects.toThrow(
      "Editing permission required",
    );
    await expect(review("leo", correctionId, true)).rejects.toThrow(
      "Editing permission required",
    );
    await expect(review("max", correctionId, true)).rejects.toThrow(
      "Room unavailable",
    );
    await expect(suggest("leo", memoryId)).rejects.toThrow(
      "Editing permission required",
    );
    await expect(suggest("max", memoryId)).rejects.toThrow("Room unavailable");
    await expect(suggest("ana", memoryId)).rejects.toThrow("You wrote this");
    await expect(
      t.mutation(api.corrections.suggest, {
        memoryId,
        text: "x",
        memoryDate: "",
        photoAssetIds: [],
        expectedRevision: 0,
      }),
    ).rejects.toThrow("Sign in required");
    // Not even the owner. Their way is a suggestion, which names them.
    for (const subject of ["rosa", "tom"])
      await expect(
        as(subject).mutation(api.memories.correct, {
          memoryId,
          text: "Mine now",
          memoryDate: "1990",
          expectedRevision: 0,
        }),
      ).rejects.toThrow("Editing permission required");
  });

  it("shows waiting suggestions to the people who can answer them", async () => {
    const { as, workspaceId, suggest, memoryId, write } = await family();
    await suggest("tom", memoryId);
    await suggest("tom", await write("rosa", "The radio was always on."));
    const waiting = (subject: string) =>
      as(subject).query(api.corrections.waiting, { workspaceId });
    expect(await waiting("rosa")).toHaveLength(2);
    expect(await waiting("ana")).toMatchObject([
      { proposedBy: "Tom", memory: { _id: memoryId } },
    ]);
    expect(await waiting("tom")).toEqual([]);
    expect(await waiting("leo")).toEqual([]);
    await expect(waiting("max")).rejects.toThrow("Room unavailable");
  });

  it("never overwrites a newer wording unseen", async () => {
    const { as, suggest, review, read, list, memoryId } = await family();
    const correctionId = await suggest("tom", memoryId);
    await as("ana").mutation(api.memories.correct, {
      memoryId,
      text: "It was the green chair.",
      memoryDate: "1998",
      expectedRevision: 0,
    });
    await expect(review("rosa", correctionId, true, 0)).rejects.toThrow(
      "This memory changed",
    );
    await expect(
      suggest("rosa", memoryId, { expectedRevision: 0 }),
    ).rejects.toThrow("This memory changed");
    const { suggestions, revision } = await read("rosa", memoryId);
    expect(suggestions[0].outdated).toBe(true);
    // Having seen the new wording, the owner can still accept.
    await review("rosa", correctionId, true, revision);
    expect((await list())[0].text).toBe("It was the blue chair.");
    expect(
      (await read("rosa", memoryId)).wordings.map(({ text, by }) => [
        by.name,
        text,
      ]),
    ).toEqual([
      ["Ana", "It was the red chair."],
      ["Ana", "It was the green chair."],
      ["Tom", "It was the blue chair."],
    ]);
  });

  it("takes one at a time from each person, and lets them take it back", async () => {
    const { as, suggest, read, memoryId, changes } = await family();
    const same = { text: " It was the red chair. ", memoryDate: "1998" };
    await expect(suggest("tom", memoryId, same)).rejects.toThrow(
      "Change the words",
    );
    await expect(suggest("tom", memoryId, { text: " " })).rejects.toThrow();
    const correctionId = await suggest("tom", memoryId);
    await expect(suggest("tom", memoryId)).rejects.toThrow("still waiting");
    expect((await read("tom", memoryId)).can.suggest).toBe(false);
    await suggest("rosa", memoryId);
    const takeBack = (subject: string) =>
      as(subject).mutation(api.corrections.takeBack, { correctionId });
    await expect(takeBack("rosa")).rejects.toThrow("permission");
    await takeBack("tom");
    expect((await read("tom", memoryId)).suggestions).toHaveLength(1);
    expect(await changes()).toEqual([
      "Tom correction taken back Ana",
      "Rosa correction suggested Ana",
      "Tom correction suggested Ana",
      "Ana added",
    ]);
  });
});

describe("two accounts of one moment", () => {
  it("keeps both, on one spot, each under its own name", async () => {
    const { differently, list, read, memoryId, as } = await family();
    const second = await differently("tom", memoryId, "There was no chair.");
    // Answering the second account still belongs to the same moment.
    const third = await differently("rosa", second, "It was a stool.");
    const notes = await list();
    expect(
      notes.map(({ _id, authorName, accountOfMemoryId }) => [
        _id,
        authorName,
        accountOfMemoryId,
      ]),
    ).toEqual([
      [third, "Rosa", memoryId],
      [second, "Tom", memoryId],
      [memoryId, "Ana", undefined],
    ]);
    expect(notes[0]).toMatchObject(viewpoint);
    expect(notes[2]).toMatchObject({ text: "It was the red chair." });
    await expect(differently("ana", third, "Again")).rejects.toThrow(
      "already told",
    );
    await expect(differently("tom", memoryId, "Again")).rejects.toThrow(
      "already told",
    );
    await expect(differently("leo", memoryId, "Me too")).rejects.toThrow(
      "Editing permission required",
    );
    await expect(differently("max", memoryId, "Me too")).rejects.toThrow(
      "Room unavailable",
    );
    // Each person changes only their own.
    await expect(
      as("ana").mutation(api.memories.remove, { memoryId: second }),
    ).rejects.toThrow("Editing permission required");
    expect((await read("tom", memoryId)).can.tellDifferently).toBe(false);
  });

  it("keeps the other accounts together when the first is deleted", async () => {
    const { as, differently, list, memoryId } = await family();
    const second = await differently("tom", memoryId, "There was no chair.");
    const third = await differently("rosa", memoryId, "It was a stool.");
    await as("ana").mutation(api.memories.remove, { memoryId });
    expect(
      (await list()).map(({ _id, accountOfMemoryId }) => [
        _id,
        accountOfMemoryId,
      ]),
    ).toEqual([
      [third, second],
      [second, undefined],
    ]);
  });
});

describe("photos behind a memory", () => {
  it("shows who added them, and opens them for members only", async () => {
    const { t, as, write, photo, read, workspaceId } = await family();
    const assetId = await photo("ana", 1, "chair.jpg");
    const memoryId = await write("ana", "The chair.", [assetId]);
    const { photos } = await read("leo", memoryId);
    expect(photos).toMatchObject([
      { assetId, name: "chair.jpg", addedBy: "Ana" },
    ]);
    expect(JSON.stringify(await read("leo", memoryId))).not.toContain(
      "storage",
    );
    const get = async (who: Pick<typeof t, "fetch">) =>
      (await who.fetch(`/assets/${assetId}`)).status;
    expect(await get(as("leo"))).toBe(200);
    expect(await get(as("max"))).toBe(404);
    expect(await get(t)).toBe(401);

    expect(await as("max").query(api.memories.detail, { memoryId })).toBeNull();
    await expect(t.query(api.memories.detail, { memoryId })).rejects.toThrow(
      "Sign in required",
    );
    expect(await as("leo").query(api.evidence.files, { workspaceId })).toEqual([
      assetId,
    ]);
    await expect(
      as("max").query(api.evidence.files, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
    await expect(
      as("max").query(api.activity.list, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
  });

  it("keeps an attached photo and clears one nobody used", async () => {
    const { t, write, photo, stored } = await family();
    await write("ana", "The chair.", [await photo("ana", 1)]);
    await photo("ana", 2);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await stored()).toBe(1);
  });

  it("moves a suggested photo to the memory when it is accepted", async () => {
    const { as, photo, suggest, review, read, memoryId, stored } =
      await family();
    const same = { text: "It was the red chair.", memoryDate: "1998" };
    const correctionId = await suggest("tom", memoryId, {
      ...same,
      photoAssetIds: [await photo("tom", 1)],
    });
    expect(await read("ana", memoryId)).toMatchObject({
      photos: [],
      suggestions: [{ photos: [{ addedBy: "Tom" }] }],
    });
    await review("rosa", correctionId, true);
    const { photos, wordings } = await read("ana", memoryId);
    expect(photos).toMatchObject([{ addedBy: "Tom" }]);
    // The words did not change, so there is no earlier wording.
    expect(wordings).toHaveLength(1);

    const removing = { evidenceId: photos[0].evidenceId };
    await expect(
      as("tom").mutation(api.evidence.removePhoto, removing),
    ).rejects.toThrow("Editing permission required");
    await as("ana").mutation(api.evidence.removePhoto, removing);
    expect(await stored()).toBe(0);
  });

  it("deletes files only when nothing uses them any more", async () => {
    const { as, write, photo, suggest, memoryId, stored, workspaceId } =
      await family();
    const shared = await photo("ana", 1);
    const first = await write("ana", "One", [shared]);
    const second = await write("ana", "Two", [shared, await photo("ana", 2)]);
    const waiting = await suggest("tom", second, {
      photoAssetIds: [await photo("tom", 3)],
    });
    expect(waiting).toBeTruthy();
    expect(await stored()).toBe(3);
    await as("ana").mutation(api.memories.remove, { memoryId: second });
    expect(await stored()).toBe(1);

    // A photo of a scene outlives the memory, and the other way around.
    const send = async (seed: number) => {
      const body = new Uint8Array([0x1f, 0x8b, 8, 0, seed]);
      const params = new URLSearchParams({
        workspaceId,
        kind: "scene",
        sizeBytes: "5",
        sha256: await sha256(body),
      });
      const response = await as("rosa").fetch(`/assets?${params}`, {
        method: "POST",
        body,
      });
      const { assetId } = (await response.json()) as { assetId: Photo };
      return await as("rosa").mutation(api.worlds.addVersion, {
        workspaceId,
        sceneAssetId: assetId,
        photoAssetIds: [shared],
        approximateDate: "1998",
        startView: { camera: [1, 1, 1], target: [0, 0, 0] },
        transform: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
      });
    };
    const scene = await send(1);
    await as("ana").mutation(api.memories.remove, { memoryId: first });
    expect(await stored()).toBe(2);
    await as("ana").mutation(api.evidence.addPhotos, {
      memoryId,
      photoAssetIds: [shared],
    });
    await as("rosa").mutation(api.worlds.removeVersion, {
      workspaceId,
      versionId: scene,
    });
    expect(await stored()).toBe(1);
  });

  it("takes photos from the author only, up to the limit", async () => {
    const { as, photo, read, memoryId, t } = await family();
    const add = async (subject: string, ...seeds: number[]) =>
      as(subject).mutation(api.evidence.addPhotos, {
        memoryId,
        photoAssetIds: await Promise.all(
          seeds.map((seed) => photo("ana", seed)),
        ),
      });
    for (const subject of ["rosa", "tom", "leo"])
      await expect(add(subject, 1)).rejects.toThrow(
        "Editing permission required",
      );
    await add("ana", 1, 2, 2);
    await expect(add("ana", 3, 4, 5, 6, 7)).rejects.toThrow("6 photos");
    expect((await read("ana", memoryId)).photos).toHaveLength(2);
    // A file of another room cannot be used, even by its ID.
    const theirs = await t.run(async (ctx) => {
      const asset = (await ctx.db.query("assets").first())!;
      const other = (await ctx.db.query("workspaces").collect())[1];
      const { _id, _creationTime, ...copy } = asset;
      void _id;
      void _creationTime;
      return ctx.db.insert("assets", { ...copy, workspaceId: other._id });
    });
    await expect(
      as("ana").mutation(api.evidence.addPhotos, {
        memoryId,
        photoAssetIds: [theirs],
      }),
    ).rejects.toThrow("no longer here");
  });
});

describe("the record of changes", () => {
  it("says who did what, and forgets the words of a deleted memory", async () => {
    const { as, t, suggest, review, memoryId, changes, workspaceId } =
      await family();
    await review("rosa", await suggest("tom", memoryId), true);
    await as("ana").mutation(api.memories.correct, {
      memoryId,
      text: "A secret about the chair.",
      memoryDate: "1998",
      expectedRevision: 1,
    });
    const list = () => as("leo").query(api.activity.list, { workspaceId });
    expect((await list())[0].memory?.opening).toBe("A secret about the chair.");
    await as("rosa").mutation(api.memories.remove, { memoryId });
    expect(await changes()).toEqual([
      "Rosa deleted Ana",
      "Ana corrected",
      "Rosa correction accepted Tom",
      "Tom correction suggested Ana",
      "Ana added",
    ]);
    expect((await list()).every(({ memory }) => memory === null)).toBe(true);
    const everything = await t.run(async (ctx) => [
      await ctx.db.query("activity").collect(),
      await ctx.db.query("corrections").collect(),
      await ctx.db.query("evidence").collect(),
    ]);
    expect(JSON.stringify(everything)).not.toContain("chair");
  });
});
