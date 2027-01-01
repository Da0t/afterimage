import type { ConvexReactClient } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { contentTypeOf, FILE_LIMITS, sha256 } from "../../../convex/lib/files";
import { poseSchema } from "@/scene/point-format";
import { fingerprint, recall } from "@/scene/remembered";
import { FileProblem } from "../scenes/files";
import { LOUNGE, type BrowserMemory, type BrowserRoom } from "./store";

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const WORDS = 200;

type Client = Pick<ConvexReactClient, "query" | "mutation">;
export type Carried = {
  workspaceId: Id<"workspaces">;
  /** The new scene of each room that is now in the private room. */
  versions: Map<string, Id<"worldVersions">>;
  rooms: number;
  memories: number;
  /** Why something is still only in this browser. Empty when all of it moved. */
  problems: string[];
};

/**
 * Puts rooms and memories from this browser into a private room. Each one is
 * reported as soon as it is stored, and can then be dropped here. What fails
 * stays. Calling it again continues, and never stores anything twice.
 */
export async function carryOver({
  workspaceId: given,
  rooms,
  memories,
  client,
  send,
  onProgress,
  onRoom,
  onMemory,
}: {
  /** Null for the person's own room, which is made if they have none. */
  workspaceId: Id<"workspaces"> | null;
  rooms: readonly BrowserRoom[];
  memories: readonly BrowserMemory[];
  client: Client;
  /** sendFile, with the person's token. */
  send: (
    workspaceId: Id<"workspaces">,
    kind: "photo" | "scene",
    file: File,
    onProgress?: (part: number) => void,
  ) => Promise<Id<"assets">>;
  onProgress?: (words: string) => void;
  /** The room and every memory in it are stored. */
  onRoom?: (id: string, versionId: Id<"worldVersions">) => void;
  onMemory?: (id: string) => void;
}): Promise<Carried> {
  const workspaceId =
    given ?? (await client.mutation(api.memories.start, {})).workspaceId;
  const done: Carried = {
    workspaceId,
    versions: new Map(),
    rooms: 0,
    memories: 0,
    problems: [],
  };
  const fail = (error: unknown, otherwise: string) => {
    const reason =
      error instanceof FileProblem
        ? error.message
        : error instanceof ConvexError && typeof error.data === "string"
          ? error.data
          : otherwise;
    if (!done.problems.includes(reason)) done.problems.push(reason);
  };
  const versions = await client.query(api.worlds.versions, { workspaceId });

  async function place(room: BrowserRoom) {
    const hash = await sha256(await room.scene.arrayBuffer());
    // An earlier try may have stored the scene before it was interrupted.
    const same = versions.find(({ scene }) => scene?.sha256 === hash);
    if (same) return same._id;
    const kept = room.photo && (await storable(room.photo));
    const ids: Id<"assets">[] = [];
    if (kept) ids.push(await send(workspaceId, "photo", kept));
    const sceneAssetId = await send(workspaceId, "scene", room.scene, (part) =>
      onProgress?.(
        `Saving room ${rooms.indexOf(room) + 1} of ${rooms.length}… ${Math.floor(part * 100)}%`,
      ),
    );
    const made = [
      room.made,
      room.photo && !kept && "The original photo could not be kept",
      kept && kept !== room.photo && "The photo is a JPEG copy",
    ]
      .filter(Boolean)
      .join(". ")
      .slice(0, WORDS);
    return await client.mutation(api.worlds.addVersion, {
      workspaceId,
      sceneAssetId,
      photoAssetIds: ids,
      approximateDate: room.date.trim() || "Date unknown",
      provenance: made || undefined,
      ...(await arrangementOf(room)),
    });
  }

  /** True when every memory of this room is stored. */
  async function write(roomId: string, versionId: Id<"worldVersions">) {
    const waiting = memories.filter((memory) => memory.roomId === roomId);
    if (!waiting.length) return true;
    const there = await client.query(api.memories.list, {
      workspaceId,
      versionId,
    });
    let all = true;
    for (const memory of waiting)
      try {
        onProgress?.("Saving your memories…");
        const { text, memoryDate, position, camera, target } = memory;
        const stored = there.some(
          (note) =>
            note.text === text.trim() &&
            note.position.every((n, i) => n === position[i]),
        );
        if (!stored) {
          const photoAssetIds: Id<"assets">[] = [];
          for (const photo of memory.photos) {
            const kept = await storable(photo);
            if (kept)
              photoAssetIds.push(await send(workspaceId, "photo", kept));
          }
          await client.mutation(api.memories.save, {
            workspaceId,
            versionId,
            text,
            memoryDate,
            position,
            camera,
            target,
            photoAssetIds,
          });
        }
        done.memories++;
        onMemory?.(memory.id);
      } catch (error) {
        all = false;
        fail(error, "The connection dropped.");
      }
    return all;
  }

  for (const room of rooms)
    try {
      onProgress?.(
        `Saving room ${rooms.indexOf(room) + 1} of ${rooms.length}…`,
      );
      const versionId = await place(room);
      done.versions.set(room.id, versionId);
      if (await write(room.id, versionId)) {
        done.rooms++;
        onRoom?.(room.id, versionId);
      }
    } catch (error) {
      fail(error, "The connection dropped.");
    }

  if (memories.some(({ roomId }) => roomId === LOUNGE)) {
    const lounge = versions.find(({ scene }) => !scene);
    if (!lounge)
      fail(
        null,
        "Your room no longer has the lounge, so memories written there stay in this browser.",
      );
    else
      try {
        await write(LOUNGE, lounge._id);
        done.versions.set(LOUNGE, lounge._id);
      } catch (error) {
        fail(error, "The connection dropped.");
      }
  }
  return done;
}

/** How the room stood while its memories were written, so their spots still fit. */
async function arrangementOf({ scene, view }: BrowserRoom) {
  const chosen = recall(await fingerprint(scene));
  if (chosen) return chosen;
  return {
    startView: poseSchema.parse(JSON.parse(await view.text())),
    transform: IDENTITY,
  };
}

/** Longest side of a copy. Enough for a print, and always within the size limit. */
const LONGEST = 3000;

/**
 * The photo itself when a room can store it. Other formats and very large files
 * become a JPEG copy. Null when this browser cannot read the picture.
 */
export async function storable(photo: File): Promise<File | null> {
  const start = new Uint8Array(await photo.slice(0, 16).arrayBuffer());
  if (contentTypeOf("photo", start) && photo.size <= FILE_LIMITS.photo.bytes)
    return photo;
  try {
    const image = await createImageBitmap(photo, {
      imageOrientation: "from-image",
    });
    const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
    const canvas = new OffscreenCanvas(
      Math.round(image.width * scale),
      Math.round(image.height * scale),
    );
    canvas
      .getContext("2d")!
      .drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await canvas.convertToBlob({
      type: "image/jpeg",
      quality: 0.9,
    });
    const name = photo.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    return null;
  }
}
