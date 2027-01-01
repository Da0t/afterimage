import { expect, it } from "vitest";
import { fadeLevels, findBorders, restoreFade } from "./old-print";

/** A w×h picture with varied content and a plain white frame of `frame` pixels. */
function scan(w: number, h: number, frame: number, tint: (v: number, c: number) => number = (v) => v) {
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, inside = x >= frame && x < w - frame && y >= frame && y < h - frame;
      for (let c = 0; c < 3; c++)
        rgba[i + c] = inside ? tint(((x * 7 + y * 13 + c * 50) % 256), c) : 250;
      rgba[i + 3] = 255;
    }
  return rgba;
}

it("finds a scanner's white frame and leaves the picture", () => {
  const b = findBorders(scan(200, 150, 10), 200, 150);
  for (const side of [b.top, b.bottom, b.left, b.right]) expect(side).toBeGreaterThanOrEqual(10);
  for (const side of [b.top, b.bottom, b.left, b.right]) expect(side).toBeLessThanOrEqual(12);
});

it("trims nothing from a photo without a border", () => {
  expect(findBorders(scan(200, 150, 0), 200, 150)).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
});

it("leaves a full-range photo alone and stretches a faded orange one", () => {
  expect(fadeLevels(scan(120, 90, 0))).toBeNull();
  const faded = scan(120, 90, 0, (v, c) => 60 + v * 0.55 + (c === 0 ? 30 : c === 2 ? -20 : 0));
  const levels = fadeLevels(faded);
  expect(levels).not.toBeNull();
  restoreFade(faded, levels!);
  expect(fadeLevels(faded)?.low.every((v) => v < 30) ?? true).toBe(true);
});
