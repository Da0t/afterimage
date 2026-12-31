import type { Capture, PhotoFacts } from "../convex/lib/capture";

const hex = (n: number) => n.toString(16).padStart(64, "0");
/** Looks far apart from each other, as photos from different spots have. */
const lookOf = (n: number) =>
  Array.from({ length: 64 }, (_, i) =>
    ((Math.imul(n + 1, 2654435761) >>> (i % 28)) ^ (i * n * 7)) & 15,
  )
    .map((digit) => digit.toString(16))
    .join("");

/** Measurements of one good photo, taken a minute after the one before. */
export const photo = (n: number, changes: Partial<PhotoFacts> = {}) => ({
  name: `IMG_${n}.jpg`,
  sha256: hex(n + 1),
  width: 4032,
  height: 3024,
  look: lookOf(n),
  sharpness: 300,
  takenAt: `2026-12-29T14:${String(n % 60).padStart(2, "0")}`,
  ...changes,
});
export const capture = (
  count = 24,
  changes: (n: number) => Partial<PhotoFacts> = () => ({}),
  approximateDate = "December 2026",
): Capture => ({
  approximateDate,
  photos: Array.from({ length: count }, (_, n) => photo(n, changes(n))),
});
