import { describe, expect, it } from "vitest";
import { ConvexError } from "convex/values";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { sha256 } from "../convex/lib/files";
import { carryOver } from "../src/components/visitor/carry-over";
import {
  LOUNGE,
  type BrowserMemory,
  type BrowserRoom,
} from "../src/components/visitor/store";
import { backend, viewpoint } from "./backend";

const room = (id: string, date: string, seed: number): BrowserRoom => ({
  id,
  date,
  scene: new File([new Uint8Array([0x1f, 0x8b, 8, 0, seed, 1, 2])], "a.spz"),
  view: new File(
    [JSON.stringify({ camera: [0, 0, 0.1], target: [0, 0, -2], orbit: 0.25 })],
    "view.json",
  ),
  photo: new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, seed])], "a.jpg"),
  made: "From one photo, with the depth estimated",
});
const memory = (id: string, roomId: string, text: string): BrowserMemory => ({
  ...viewpoint,
  id,
  roomId,
  text,
  memoryDate: "1988",
  photos: [],
  writtenAt: 0,
});

async function visitor() {
  const as = backend().withIdentity({ subject: "ana" });
  const { workspaceId } = await as.mutation(api.memories.start, {});
  const send = async (
    _: Id<"workspaces">,
    kind: "photo" | "scene",
    file: File,
  ) => {
    const body = await file.arrayBuffer();
    const params = new URLSearchParams({
      workspaceId,
      kind,
      sizeBytes: String(file.size),
      sha256: await sha256(body),
      name: file.name,
    });
    const response = await as.fetch(`/assets?${params}`, {
      method: "POST",
      body,
    });
    return ((await response.json()) as { assetId: Id<"assets"> }).assetId;
  };
  return { as, workspaceId, send };
}

describe("moving a visitor's work into a private room", () => {
  const rooms = [room("one", "1988", 1), room("two", "", 2)];
  const memories = [
    memory("a", "one", "Peas on the porch"),
    memory("b", "two", "The new sofa"),
    memory("c", LOUNGE, "Hello"),
  ];

  it("keeps photos, dates, how it was made, and each memory in its own room", async () => {
    const { as, workspaceId, send } = await visitor();
    const moved: string[] = [];
    const done = await carryOver({
      workspaceId: null,
      rooms,
      memories,
      client: as as never,
      send,
      onRoom: (id) => moved.push(id),
      onMemory: (id) => moved.push(id),
    });
    expect(done).toMatchObject({ rooms: 2, memories: 3, problems: [] });
    // A room is only reported once its memories are safe.
    expect(moved).toEqual(["a", "one", "b", "two", "c"]);
    const versions = await as.query(api.worlds.versions, { workspaceId });
    expect(
      versions
        .filter(({ scene }) => scene)
        .map((version) => [
          version.approximateDate,
          version.provenance,
          version.photos.length,
          version.startView?.orbit,
        ]),
    ).toEqual([
      ["1988", "From one photo, with the depth estimated", 1, 0.25],
      ["Date unknown", "From one photo, with the depth estimated", 1, 0.25],
    ]);
    for (const [id, text] of [
      ["one", "Peas on the porch"],
      ["two", "The new sofa"],
      [LOUNGE, "Hello"],
    ]) {
      const notes = await as.query(api.memories.list, {
        workspaceId,
        versionId: done.versions.get(id)!,
      });
      expect(notes.map((note) => note.text)).toEqual([text]);
    }
  });

  it("continues after a failure without storing anything twice", async () => {
    const { as, workspaceId, send } = await visitor();
    let saves = 0;
    const flaky = {
      query: as.query,
      mutation: async (name: typeof api.memories.save, args: never) => {
        const result = await as.mutation(name, args);
        // The answer to the second save is lost, though it was stored.
        if ("text" in (args as object) && ++saves === 2)
          throw new Error("offline");
        return result;
      },
    };
    const kept: string[] = [];
    const all = {
      workspaceId,
      send,
      onRoom: (id: string) => kept.push(id),
    };
    const first = await carryOver({
      ...all,
      rooms,
      memories,
      client: flaky as never,
    });
    expect(first.problems).toEqual(["The connection dropped."]);
    expect(kept).toEqual(["one"]);

    const second = await carryOver({
      ...all,
      rooms: rooms.slice(1),
      memories: memories.slice(1),
      client: as as never,
    });
    expect(second.problems).toEqual([]);
    expect(await as.query(api.worlds.versions, { workspaceId })).toHaveLength(
      3,
    );
    expect(
      await as.query(api.memories.list, {
        workspaceId,
        versionId: second.versions.get("two")!,
      }),
    ).toHaveLength(1);
  });

  it("moves the rest when one room is refused", async () => {
    const { as, workspaceId, send } = await visitor();
    const done = await carryOver({
      workspaceId,
      rooms,
      memories,
      client: as as never,
      send: async (to, kind, file) => {
        if (file === rooms[0].scene) throw new ConvexError("This room is full.");
        return await send(to, kind, file);
      },
    });
    expect(done).toMatchObject({
      rooms: 1,
      memories: 2,
      problems: ["This room is full."],
    });
    expect(done.versions.has("one")).toBe(false);
  });
});
