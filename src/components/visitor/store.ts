/**
 * What someone makes before signing in, kept in this browser and nowhere else:
 * rooms made from photos, and memories in them or in the example lounge. It
 * moves into a private room after they sign in, see carry-over.ts.
 */
import type { Viewpoint } from "@/scene/types";

export type BrowserRoom = {
  id: string;
  scene: File;
  /** The view.json that came with the scene. */
  view: File;
  /** The picture the room was made from. */
  photo?: File;
  /** In the person's own words. Empty until they say. */
  date: string;
  /** How the room was made, in words shown to people. */
  made?: string;
};
/** The room ID of memories in the example lounge. */
export const LOUNGE = "lounge";
export type BrowserMemory = Viewpoint & {
  id: string;
  /** The room it belongs to. Spots only mean something in their own room. */
  roomId: string;
  text: string;
  memoryDate: string;
  photos: File[];
  writtenAt: number;
};
export type Kept = {
  rooms: BrowserRoom[];
  memories: BrowserMemory[];
  openId: string | null;
};

const NAME = "afterimage-visitor";
const ROOMS = "rooms",
  MEMORIES = "memories";
const OPEN_ID = "afterimage:visitor-room";

let database: Promise<IDBDatabase> | undefined;
function connect() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(ROOMS, { keyPath: "id" });
      request.result.createObjectStore(MEMORIES, { keyPath: "id" });
    };
    request.onsuccess = () => {
      // The browser may close it, such as when someone clears the site's data.
      request.result.onclose = () => (database = undefined);
      resolve(request.result);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

async function write(
  change: (rooms: IDBObjectStore, memories: IDBObjectStore) => void,
) {
  const db = await connect();
  await new Promise<void>((resolve, reject) => {
    const work = db.transaction([ROOMS, MEMORIES], "readwrite");
    work.oncomplete = () => resolve();
    work.onerror = work.onabort = () => reject(work.error);
    change(work.objectStore(ROOMS), work.objectStore(MEMORIES));
  });
}
async function all<T>(name: typeof ROOMS | typeof MEMORIES) {
  const db = await connect();
  return await new Promise<T[]>((resolve, reject) => {
    const request = db.transaction(name).objectStore(name).getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Everything kept here. Rejects when the browser lets pages keep nothing. */
export async function loadKept(): Promise<Kept> {
  const [rooms, memories] = await Promise.all([
    all<BrowserRoom & { order: number }>(ROOMS),
    all<BrowserMemory>(MEMORIES),
  ]);
  let openId: string | null = null;
  try {
    openId = localStorage.getItem(OPEN_ID);
  } catch {
    // The lounge opens instead.
  }
  return {
    rooms: rooms
      .sort((a, b) => a.order - b.order)
      .map(({ id, scene, view, photo, date, made }) => ({
        id,
        scene,
        view,
        photo,
        date,
        made,
      })),
    memories: memories.sort((a, b) => a.writtenAt - b.writtenAt),
    openId: rooms.some(({ id }) => id === openId) ? openId : null,
  };
}

/**
 * Keeps the rooms of `now`. Only rooms that were in `before` are deleted, so a
 * second tab never removes what the first one made. Their memories go in the
 * same step: a spot means nothing without its room.
 */
export async function keepRooms(
  before: readonly BrowserRoom[],
  now: readonly BrowserRoom[],
) {
  const changed = now.filter((room, i) => before[i] !== room);
  const gone = before.filter(({ id }) => !now.some((room) => room.id === id));
  if (!changed.length && !gone.length) return;
  await write((rooms, memories) => {
    for (const room of changed)
      rooms.put({ ...room, order: now.indexOf(room) });
    for (const { id } of gone) rooms.delete(id);
    if (!gone.length) return;
    const each = memories.openCursor();
    each.onsuccess = () => {
      const at = each.result;
      if (!at) return;
      const { roomId } = at.value as BrowserMemory;
      if (gone.some(({ id }) => id === roomId)) at.delete();
      at.continue();
    };
  });
}
export function keepOpenId(id: string | null) {
  try {
    if (id) localStorage.setItem(OPEN_ID, id);
    else localStorage.removeItem(OPEN_ID);
  } catch {
    // The lounge opens next time.
  }
}
export const keepMemory = (memory: BrowserMemory) =>
  write((_, memories) => memories.put(memory));
export const dropMemories = (ids: readonly string[]) =>
  write((_, memories) => {
    for (const id of ids) memories.delete(id);
  });

/**
 * Remembers, for this tab only, that someone signs in to save what they made.
 * Anyone who signs in another way is asked first: it may not be theirs.
 */
const ASKED = "afterimage:save-after-sign-in";
export function askToSave() {
  try {
    sessionStorage.setItem(ASKED, "1");
  } catch {
    // They are asked again after signing in.
  }
}
export function takeAskedToSave() {
  try {
    const asked = sessionStorage.getItem(ASKED) === "1";
    sessionStorage.removeItem(ASKED);
    return asked;
  } catch {
    return false;
  }
}
