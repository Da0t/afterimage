import { z } from "zod";
import { poseSchema } from "./point-format";
import type { Arrangement } from "./types";

/**
 * Remembers on this device how a file someone looks at was turned and where it
 * should open. Only numbers are kept, never the file or its name.
 */
const PREFIX = "afterimage:view:";
const schema = z.object({
  startView: poseSchema,
  transform: z.array(z.number().finite()).length(16),
});
const EDGE = 64 * 1024;

/** Tells files apart by their size and both ends. It does not prove identity. */
export async function fingerprint(file: Blob) {
  const ends = [file.slice(0, EDGE), file.slice(-EDGE)];
  let hash = 0x811c9dc5;
  for (const end of ends)
    for (const byte of new Uint8Array(await end.arrayBuffer()))
      hash = Math.imul(hash ^ byte, 0x01000193) >>> 0;
  return `${file.size}-${hash.toString(16)}`;
}

export function recall(key: string): Arrangement | undefined {
  try {
    const kept = localStorage.getItem(PREFIX + key);
    return kept ? schema.parse(JSON.parse(kept)) : undefined;
  } catch {
    // Storage can be blocked or hold something old. The file still opens.
    return undefined;
  }
}

/** False when this browser does not let pages keep anything. */
export function remember(key: string, arrangement: Arrangement) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(arrangement));
    return true;
  } catch {
    return false;
  }
}
