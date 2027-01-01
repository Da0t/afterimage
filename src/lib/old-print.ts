/**
 * Old family photos are usually scans of prints: a white or black border from
 * the scanner or the print itself, and colors that faded or turned orange.
 * Both confuse depth. These work on plain RGBA pixels so they can be tested.
 */

export type Borders = { top: number; bottom: number; left: number; right: number };

/** No more than this share of a side is ever taken as border. */
const MOST_BORDER = 0.15;

const luma = (rgba: ArrayLike<number>, i: number) =>
  0.299 * rgba[i] + 0.587 * rgba[i + 1] + 0.114 * rgba[i + 2];

/** The mean and spread of brightness along one row or column. */
function line(rgba: ArrayLike<number>, w: number, start: number, step: number, count: number) {
  let sum = 0, squares = 0;
  for (let k = 0; k < count; k++) {
    const v = luma(rgba, (start + k * step) * 4);
    sum += v;
    squares += v * v;
  }
  const mean = sum / count;
  return { mean, spread: Math.sqrt(Math.max(0, squares / count - mean * mean)) };
}

/** Rows and columns at each edge that are plain border, not picture. */
export function findBorders(rgba: ArrayLike<number>, w: number, h: number): Borders {
  const plain = (l: { mean: number; spread: number }, edge: number) =>
    l.spread < 14 && (l.mean > 210 || l.mean < 45 || Math.abs(l.mean - edge) < 12);
  const walk = (count: number, at: (k: number) => { mean: number; spread: number }) => {
    const edge = at(0).mean;
    let k = 0;
    while (k < Math.floor(count * MOST_BORDER) && plain(at(k), edge)) k++;
    // A border of a pixel or two is just the edge of the picture.
    return k >= 3 ? k + 1 : 0;
  };
  return {
    top: walk(h, (y) => line(rgba, w, y * w, 1, w)),
    bottom: walk(h, (y) => line(rgba, w, (h - 1 - y) * w, 1, w)),
    left: walk(w, (x) => line(rgba, w, x, w, h)),
    right: walk(w, (x) => line(rgba, w, w - 1 - x, w, h)),
  };
}

export type Levels = { low: number[]; high: number[] } | null;

/**
 * How to stretch each color back to full range, or null for a photo that
 * already uses it and has no cast. Recent photos come through untouched.
 */
export function fadeLevels(rgba: ArrayLike<number>): Levels {
  const counts = [0, 1, 2].map(() => new Uint32Array(256));
  const n = rgba.length / 4;
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) counts[c][rgba[i * 4 + c]]++;
  const at = (c: number, share: number) => {
    let seen = 0;
    for (let v = 0; v < 256; v++) if ((seen += counts[c][v]) >= share * n) return v;
    return 255;
  };
  const low = [0, 1, 2].map((c) => at(c, 0.005)), high = [0, 1, 2].map((c) => at(c, 0.995));
  const range = Math.min(...high.map((v, c) => v - low[c]));
  const middles = high.map((v, c) => (v + low[c]) / 2);
  const cast = Math.max(...middles) - Math.min(...middles);
  if (range >= 205 && cast < 22) return null;
  return { low, high };
}

/** Applies fadeLevels in place, softened so it never looks over-processed. */
export function restoreFade(rgba: Uint8ClampedArray, levels: NonNullable<Levels>, strength = 0.85) {
  const maps = [0, 1, 2].map((c) => {
    const map = new Uint8ClampedArray(256), span = Math.max(1, levels.high[c] - levels.low[c]);
    for (let v = 0; v < 256; v++)
      map[v] = v + strength * (((v - levels.low[c]) * 255) / span - v);
    return map;
  });
  for (let i = 0; i < rgba.length; i += 4)
    for (let c = 0; c < 3; c++) rgba[i + c] = maps[c][rgba[i + c]];
}
