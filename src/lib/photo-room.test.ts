import { expect, it } from "vitest";
import { photoSplats, spzBytes, toMetres } from "./photo-room";

it("maps closer disparity to nearer metres within a room", () => {
  const depth = toMetres(Float32Array.from({ length: 100 }, (_, i) => i / 99));
  expect(depth[0]).toBeCloseTo(7, 2);
  expect(depth[99]).toBeCloseTo(0.8, 2);
});

it("puts one splat per pixel in front of the camera and leaves object edges as gaps", () => {
  const gw = 20, gh = 10, rgba = new Uint8ClampedArray(gw * gh * 4).fill(200);
  const depth = Float32Array.from({ length: gw * gh }, (_, i) => (i % gw < 10 ? 3 : 1));
  const splats = photoSplats(rgba, gw, gh, depth, gw, gh);
  expect(splats.n).toBeGreaterThan(0);
  expect(splats.n).toBeLessThan(gw * gh);
  for (let i = 0; i < splats.n; i++) expect(splats.position[i * 3 + 2]).toBeLessThan(0);
});

it("writes an SPZ version 2 header and body of the expected size", () => {
  const n = 2, bytes = spzBytes(new Float32Array([0, 0, -1, 0.5, 0.5, -2]), new Uint8ClampedArray([255, 0, 0, 0, 255, 0]), new Float32Array([0.01, 0.02]), n);
  const view = new DataView(bytes.buffer);
  expect(view.getUint32(0, true)).toBe(0x5053474e);
  expect(view.getUint32(4, true)).toBe(2);
  expect(view.getUint32(8, true)).toBe(n);
  expect(bytes[13]).toBe(12);
  expect(bytes.length).toBe(16 + n * 19);
});
