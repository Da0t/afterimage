/**
 * What a room may store, shared by the backend and the interface. The caps keep
 * a family inside Convex's free plan: 1 GB stored and 1 GB sent each month for
 * the whole app.
 */
const MB = 1024 * 1024;

export const FILE_LIMITS = {
  scene: { bytes: 20 * MB, label: "20 MB" },
  photo: { bytes: 10 * MB, label: "10 MB" },
};
export type StoredKind = keyof typeof FILE_LIMITS;
export const isStoredKind = (kind: unknown): kind is StoredKind =>
  typeof kind === "string" && Object.hasOwn(FILE_LIMITS, kind);

export const ROOM_LIMIT = { bytes: 200 * MB, label: "200 MB" };
export const MAX_PHOTOS_PER_SCENE = 10;
export const MAX_PHOTOS_PER_MEMORY = 6;
export const MAX_SCENES_PER_ROOM = 20;

const startsWith = (bytes: Uint8Array, ...magic: number[]) =>
  magic.every((value, i) => bytes[i] === value);

/**
 * The type of a file, read from its own bytes. Names and types sent by a browser
 * are never trusted. Null means the file is not the kind it was said to be.
 */
export function contentTypeOf(kind: StoredKind, bytes: Uint8Array) {
  if (kind === "photo") {
    if (startsWith(bytes, 0xff, 0xd8, 0xff)) return "image/jpeg";
    if (startsWith(bytes, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))
      return "image/png";
    return null;
  }
  // SPZ files are gzipped, except the newest version, which starts with NGSP.
  if (
    startsWith(bytes, 0x1f, 0x8b) ||
    startsWith(bytes, 0x4e, 0x47, 0x53, 0x50)
  )
    return SPLATS;
  // The points sit between the first and last fields, whatever their order.
  const text = new TextDecoder();
  const ends = [bytes.subarray(0, 4096), bytes.subarray(-4096)];
  if (
    text.decode(ends[0]).trimStart().startsWith("{") &&
    ends.some((end) =>
      /"format"\s*:\s*"afterimage-points-v1"/.test(text.decode(end)),
    )
  )
    return POINTS;
  return null;
}
const SPLATS = "application/octet-stream";
const POINTS = "application/json";

/** The viewer picks its decoder by the end of the name. */
export const sceneFileName = (contentType: string) =>
  contentType === POINTS ? "scene.room.json" : "scene.spz";

/** A SHA-256 hash in lowercase hex. */
export async function sha256(bytes: BufferSource) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, (value) => value.toString(16).padStart(2, "0")).join(
    "",
  );
}
