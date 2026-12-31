/** Measurements of a photo that say something about it without showing it. */
export type Gray = { values: Float32Array; width: number; height: number };

/** Brightness from canvas pixels, which hold red, green, blue and opacity. */
export function grayOf(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
): Gray {
  const values = new Float32Array(width * height);
  for (let i = 0; i < values.length; i++)
    values[i] =
      0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
  return { values, width, height };
}

/** Variance of the Laplacian, as in scripts/reconstruction/photos.py. */
export function sharpnessOf({ values, width, height }: Gray) {
  let sum = 0,
    squares = 0,
    count = 0;
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      const edge =
        4 * values[i] -
        values[i - 1] -
        values[i + 1] -
        values[i - width] -
        values[i + width];
      sum += edge;
      squares += edge * edge;
      count++;
    }
  return count ? squares / count - (sum / count) ** 2 : 0;
}

/**
 * Whether each part of the photo is brighter than the part to its left, on a
 * 16 by 16 grid, in hex. It survives resizing and recompression, and moves with
 * the camera.
 */
export function lookOf({ values, width, height }: Gray) {
  const columns = 17,
    rows = 16;
  const sums = new Float64Array(columns * rows),
    counts = new Uint32Array(columns * rows);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cell =
        Math.floor((y * rows) / height) * columns +
        Math.floor((x * columns) / width);
      sums[cell] += values[y * width + x];
      counts[cell]++;
    }
  let look = "";
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns - 1; x += 4) {
      let digit = 0;
      for (let k = 0; k < 4; k++) {
        const cell = y * columns + x + k;
        const brighter =
          sums[cell + 1] / (counts[cell + 1] || 1) >
          sums[cell] / (counts[cell] || 1);
        digit = digit * 2 + (brighter ? 1 : 0);
      }
      look += digit.toString(16);
    }
  return look;
}
