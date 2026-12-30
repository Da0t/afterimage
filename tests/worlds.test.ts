import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { ROOM_LIMIT, sha256 } from "../convex/lib/files";
import { backend, viewpoint } from "./backend";

type Backend = ReturnType<typeof backend>;
type Workspace = Id<"workspaces">;

const encode = (text: string) => new TextEncoder().encode(text);
/** Starts like the real thing. Only a viewer reads further. */
const splats = (seed = 0) => new Uint8Array([0x1f, 0x8b, 8, 0, seed, 1, 2, 3]);
const jpeg = (seed = 0) => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed, 9]);
const points = encode(
  `{"title":"Room","points":[],"format": "afterimage-points-v1"}`,
);

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const turned = [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1];
const arrangement = {
  startView: { camera: [1, 1.6, 2], target: [0, 1, 0] },
  transform: identity,
};

async function upload(
  as: Pick<Backend, "fetch">,
  workspaceId: Workspace,
  bytes: Uint8Array<ArrayBuffer>,
  changes: Record<string, string> = {},
) {
  const params = new URLSearchParams({
    workspaceId,
    kind: "scene",
    sizeBytes: String(bytes.byteLength),
    sha256: await sha256(bytes),
    ...changes,
  });
  const response = await as.fetch(`/assets?${params}`, {
    method: "POST",
    body: bytes,
  });
  const body = (await response.json()) as {
    assetId: Id<"assets">;
    error?: string;
  };
  return { status: response.status, ...body };
}

/** A room with an owner, an editor, a viewer and someone from another room. */
async function family() {
  const t = backend();
  const as = (subject: string) => t.withIdentity({ subject });
  const room = await as("owner").mutation(api.memories.start, {});
  const { workspaceId } = room;
  for (const role of ["editor", "viewer"] as const)
    await t.run((ctx) =>
      ctx.db.insert("memberships", { workspaceId, subject: role, role }),
    );
  await as("outsider").mutation(api.memories.start, {});
  const add = async (
    subject: string,
    approximateDate: string,
    bytes = splats(),
    photoAssetIds: Id<"assets">[] = [],
  ) =>
    await as(subject).mutation(api.worlds.addVersion, {
      workspaceId,
      sceneAssetId: (await upload(as(subject), workspaceId, bytes)).assetId,
      photoAssetIds,
      approximateDate,
      ...arrangement,
    });
  const versions = () =>
    as("viewer").query(api.worlds.versions, { workspaceId });
  /** What storage really holds. Each must belong to one asset, and no more. */
  const files = () =>
    t.run(async (ctx) => {
      const assets = await ctx.db.query("assets").collect();
      const stored = await ctx.db.system.query("_storage").collect();
      expect(assets.map((asset) => asset.storageId).sort()).toEqual(
        stored.map((file) => file._id).sort(),
      );
      return assets;
    });
  return { t, as, room, workspaceId, add, versions, files };
}

// Uploads schedule a cleanup a day ahead, which must not outlive a test.
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("private files", () => {
  it("sends a file to members and to nobody else", async () => {
    const { t, as, workspaceId } = await family();
    const { assetId, status } = await upload(
      as("editor"),
      workspaceId,
      splats(),
    );
    expect(status).toBe(200);
    const get = (who: Pick<Backend, "fetch">, headers = {}) =>
      who.fetch(`/assets/${assetId}`, { headers });
    for (const member of ["owner", "editor", "viewer"]) {
      const response = await get(as(member));
      expect(response.status).toBe(200);
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(splats());
      expect(response.headers.get("Cache-Control")).toContain("no-store");
    }
    expect((await get(t)).status).toBe(401);
    expect((await get(as("outsider"))).status).toBe(404);
    expect((await as("owner").fetch("/assets/nonsense")).status).toBe(404);

    // A kept copy is confirmed without sending the file, but only to members.
    const kept = { "If-None-Match": `"${await sha256(splats())}"` };
    expect((await get(as("viewer"), kept)).status).toBe(304);
    await t.run(async (ctx) => {
      const viewer = await ctx.db
        .query("memberships")
        .withIndex("by_workspace_subject", (q) =>
          q.eq("workspaceId", workspaceId).eq("subject", "viewer"),
        )
        .unique();
      await ctx.db.delete("memberships", viewer!._id);
    });
    expect((await get(as("viewer"), kept)).status).toBe(404);
    expect((await get(as("viewer"))).status).toBe(404);
  });

  it("takes files only from people who may add to the room", async () => {
    const { t, as, workspaceId, files } = await family();
    const send = (who: Pick<Backend, "fetch">) =>
      upload(who, workspaceId, splats());
    expect((await send(t)).status).toBe(401);
    expect((await send(as("outsider"))).status).toBe(404);
    expect(await send(as("viewer"))).toMatchObject({
      status: 403,
      error: "Editing permission required",
    });
    expect(await files()).toEqual([]);
  });

  it("checks type, size and hash itself", async () => {
    const { as, workspaceId, files } = await family();
    const send = (
      bytes: Uint8Array<ArrayBuffer>,
      changes?: Record<string, string>,
    ) => upload(as("owner"), workspaceId, bytes, changes);

    expect((await send(encode("<svg onload=alert(1)>"))).status).toBe(415);
    expect((await send(splats(), { kind: "photo" })).status).toBe(415);
    expect((await send(jpeg())).status).toBe(415);
    expect((await send(splats(), { kind: "audio" })).status).toBe(400);
    expect(await send(splats(), { sizeBytes: "20971521" })).toMatchObject({
      status: 400,
      error: "Choose a scene smaller than 20 MB.",
    });
    expect((await send(new Uint8Array())).error).toBe("This file is empty.");
    // Longer or shorter than announced, or not what was announced.
    for (const changes of <Record<string, string>[]>[
      { sizeBytes: "3" },
      { sizeBytes: "900" },
      { sha256: "0".repeat(64) },
    ])
      expect((await send(splats(), changes)).error).toContain("damaged");
    expect(await files()).toEqual([]);

    expect((await send(points)).status).toBe(200);
    expect((await send(jpeg(), { kind: "photo" })).status).toBe(200);
    expect((await files()).map((file) => file.contentType)).toEqual([
      "application/json",
      "image/jpeg",
    ]);
  });

  it("stops when the room is full, and stores the same file once", async () => {
    const { t, as, workspaceId, files } = await family();
    const first = await upload(as("owner"), workspaceId, splats());
    await t.run((ctx) =>
      ctx.db.patch("assets", first.assetId, { sizeBytes: ROOM_LIMIT.bytes }),
    );
    expect((await upload(as("owner"), workspaceId, splats(1))).error).toContain(
      "This room is full",
    );
    expect(await upload(as("editor"), workspaceId, splats())).toEqual(first);
    expect(await files()).toHaveLength(1);
  });

  it("deletes an upload nobody used after a day", async () => {
    const { as, workspaceId, add, t, files } = await family();
    await add("owner", "1998", splats(1));
    await upload(as("owner"), workspaceId, splats(2));
    expect(await files()).toHaveLength(2);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await files()).map((file) => file.sha256)).toEqual([
      await sha256(splats(1)),
    ]);
  });

  it("answers other origins, so the app can send a token", async () => {
    const response = await backend().fetch("/assets/any", {
      method: "OPTIONS",
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("Access-Control-Allow-Headers")).toContain(
      "Authorization",
    );
  });
});

describe("a room at two times", () => {
  it("keeps scenes with their dates, and memories with their scene", async () => {
    const { as, room, workspaceId, add, versions } = await family();
    const before = await add("owner", " Summer 1998 ", splats(1));
    // The lounge stood in until now, so the room opens on its own scene.
    expect(await as("viewer").query(api.memories.room, {})).toEqual({
      workspaceId,
      versionId: before,
    });
    const after = await add("editor", "2024", splats(2));
    expect(await as("viewer").query(api.memories.room, {})).toMatchObject({
      versionId: before,
    });

    for (const versionId of [before, after])
      await as("editor").mutation(api.memories.save, {
        ...viewpoint,
        workspaceId,
        versionId,
        text: `In ${versionId}`,
        memoryDate: "Unknown",
      });
    for (const versionId of [before, after]) {
      const notes = await as("viewer").query(api.memories.list, {
        workspaceId,
        versionId,
      });
      expect(notes.map((note) => note.text)).toEqual([`In ${versionId}`]);
    }
    const listed = await versions();
    expect(listed.map((version) => version._id)).toEqual([
      room.versionId,
      before,
      after,
    ]);
    expect(listed[1]).toMatchObject({
      eraLabel: "Summer 1998",
      approximateDate: "Summer 1998",
      startView: arrangement.startView,
      transform: identity,
      hasMemories: true,
      opening: true,
      canChange: false,
    });
    // Storage IDs and URLs stay on the server.
    expect(JSON.stringify(listed)).not.toContain("storage");
    await expect(
      as("outsider").query(api.worlds.versions, { workspaceId }),
    ).rejects.toThrow("Room unavailable");
  });

  it("refuses scenes that are not this room's to use", async () => {
    const { as, workspaceId, add } = await family();
    await expect(add("viewer", "1998")).rejects.toThrow();
    const other = (await as("outsider").query(api.memories.room, {}))!;
    const theirs = await upload(as("outsider"), other.workspaceId, splats(7));
    const photo = await upload(as("owner"), workspaceId, jpeg(), {
      kind: "photo",
    });
    const use = (sceneAssetId: Id<"assets">, changes = {}) =>
      as("owner").mutation(api.worlds.addVersion, {
        workspaceId,
        sceneAssetId,
        photoAssetIds: [],
        approximateDate: "1998",
        ...arrangement,
        ...changes,
      });
    await expect(use(theirs.assetId)).rejects.toThrow("no longer here");
    await expect(use(photo.assetId)).rejects.toThrow("no longer here");
    const mine = (await upload(as("owner"), workspaceId, splats())).assetId;
    await expect(use(mine, { photoAssetIds: [mine] })).rejects.toThrow();
    await expect(use(mine, { approximateDate: " " })).rejects.toThrow("guess");
    await expect(use(mine, { transform: [1, 2] })).rejects.toThrow("viewpoint");
    await use(mine);
    await expect(use(mine)).rejects.toThrow("already in the room");
  });

  it("lets the person who added a scene, or the owner, change it", async () => {
    const { as, room, workspaceId, add, versions } = await family();
    const versionId = await add("editor", "1998");
    const at = { workspaceId, versionId };
    const words = { ...at, approximateDate: "1997", name: "Before the move" };
    await as("editor").mutation(api.worlds.describe, words);
    expect((await versions())[1]).toMatchObject({
      eraLabel: "Before the move",
      approximateDate: "1997",
    });
    await expect(
      as("viewer").mutation(api.worlds.describe, words),
    ).rejects.toThrow("Editing permission required");
    await expect(
      as("editor").mutation(api.worlds.describe, {
        ...words,
        versionId: room.versionId,
      }),
    ).rejects.toThrow("Editing permission required");
    await expect(
      as("editor").mutation(api.worlds.setOpening, at),
    ).rejects.toThrow("Owner permission required");
    await as("owner").mutation(api.worlds.setOpening, {
      ...at,
      versionId: room.versionId,
    });
    expect((await versions())[0].opening).toBe(true);
  });

  it("does not turn or remove a scene under its memories", async () => {
    const { as, workspaceId, add } = await family();
    const versionId = await add("owner", "1998");
    const owner = as("owner");
    const at = { workspaceId, versionId };
    await owner.mutation(api.worlds.arrange, {
      ...at,
      ...arrangement,
      transform: turned,
    });
    const memoryId = await owner.mutation(api.memories.save, {
      ...at,
      ...viewpoint,
      text: "Here",
      memoryDate: "1998",
    });
    await expect(
      owner.mutation(api.worlds.arrange, { ...at, ...arrangement }),
    ).rejects.toThrow("cannot be turned");
    // Another start view moves nothing.
    await owner.mutation(api.worlds.arrange, {
      ...at,
      startView: { camera: [3, 1, 3], target: [0, 0, 0] },
      transform: turned,
    });
    await expect(owner.mutation(api.worlds.removeVersion, at)).rejects.toThrow(
      "Delete the memories",
    );
    await owner.mutation(api.memories.remove, { memoryId });
    await owner.mutation(api.worlds.removeVersion, at);
  });

  it("removes files with their scene, except photos another scene uses", async () => {
    const { as, room, workspaceId, add, versions, files } = await family();
    const photo = async (seed: number) =>
      (
        await upload(as("owner"), workspaceId, jpeg(seed), {
          kind: "photo",
          name: `${seed}.jpg`,
        })
      ).assetId;
    const [shared, single] = [await photo(1), await photo(2)];
    const first = await add("owner", "1998", splats(1), [shared, single]);
    const second = await add("owner", "2024", splats(2), [shared]);
    expect((await versions())[1].photos.map((p) => p.name)).toEqual([
      "1.jpg",
      "2.jpg",
    ]);
    const remove = (versionId: Id<"worldVersions">) =>
      as("owner").mutation(api.worlds.removeVersion, {
        workspaceId,
        versionId,
      });
    await remove(first);
    const left = (await files()).map((file) => file.sha256);
    expect(left.sort()).toEqual(
      [await sha256(jpeg(1)), await sha256(splats(2))].sort(),
    );
    // The room opened on the removed scene, so it moves to the other real one.
    expect(await as("viewer").query(api.memories.room, {})).toMatchObject({
      versionId: second,
    });
    await remove(second);
    expect(await files()).toEqual([]);
    await expect(remove(room.versionId)).rejects.toThrow("needs one scene");
  });
});
