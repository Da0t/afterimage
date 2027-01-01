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
  name: typeof ROOMS | typeof MEMORIES,
  change: (store: IDBObjectStore) => void,
) {
  const db = await connect();
  await new Promise<void>((resolve, reject) => {
    const work = db.transaction(name, "readwrite");
    work.oncomplete = () => resolve();
    work.onerror = work.onabort = () => reject(work.error);
    change(work.objectStore(name));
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
 * second tab never removes what the first one made.
 */
export async function keepRooms(
  before: readonly BrowserRoom[],
  now: readonly BrowserRoom[],
) {
  const changed = now.filter((room, i) => before[i] !== room);
  const gone = before.filter(({ id }) => !now.some((room) => room.id === id));
  if (!changed.length && !gone.length) return;
  await write(ROOMS, (store) => {
    for (const room of changed)
      store.put({ ...room, order: now.indexOf(room) });
    for (const { id } of gone) store.delete(id);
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
  write(MEMORIES, (store) => store.put(memory));
export const dropMemories = (ids: readonly string[]) =>
  write(MEMORIES, (store) => {
    for (const id of ids) store.delete(id);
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
