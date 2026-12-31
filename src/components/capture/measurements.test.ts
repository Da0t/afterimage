import { describe, expect, it } from "vitest";
import { grayOf, lookOf, sharpnessOf } from "./pixels";
import { takenAt } from "./taken-at";

/** The details a camera writes: a place, and the time inside a second table. */
function exif(little: boolean, date = "1998:07:04 16:30:59", tag = 0x9003) {
  const bytes = new Uint8Array(100);
  const view = new DataView(bytes.buffer);
  const entry = (at: number, id: number, type: number, n: number, v: number) => {
    view.setUint16(at, id, little);
    view.setUint16(at + 2, type, little);
    view.setUint32(at + 4, n, little);
    view.setUint32(at + 8, v, little);
  };
  view.setUint16(0, little ? 0x4949 : 0x4d4d);
  view.setUint16(2, 42, little);
  view.setUint32(4, 8, little);
  view.setUint16(8, 2, little);
  entry(10, 0x8825, 4, 1, 90); // Where it was taken
  entry(22, 0x8769, 4, 1, 40);
  view.setUint16(40, 1, little);
  entry(42, tag, 2, 20, 60);
  bytes.set(new TextEncoder().encode(date), 60);
  return bytes;
}
const file = (mark: string, details: Uint8Array) =>
  new Uint8Array([
    0xff,
    0xd8,
    ...new TextEncoder().encode("EXTRA Exif eXIf then"),
    ...new TextEncoder().encode(mark),
    ...details,
    1,
    2,
  ]);

describe("the date a camera recorded", () => {
  it("is read from JPEG, HEIC and PNG details in both byte orders", () => {
    for (const mark of ["Exif\0\0", "eXIf"])
      for (const little of [true, false])
        expect(takenAt(file(mark, exif(little)))).toBe("1998-07-04T16:30");
    expect(takenAt(file("eXIf", exif(true, undefined, 0x9004)))).toBe(
      "1998-07-04T16:30",
    );
  });
  it("is missing when it is blank, impossible or cut off", () => {
    const whole = file("Exif\0\0", exif(true));
    for (const bytes of [
      new Uint8Array(),
      new Uint8Array(5000).fill(0x45),
      file("Exif\0\0", exif(true, "0000:00:00 00:00:00")),
      file("Exif\0\0", exif(true, "2026:13:45 16:30:00")),
      file("Exif\0\0", exif(true, undefined, 0x0132)), // last edited
      whole.subarray(0, 60),
    ])
      expect(takenAt(bytes)).toBeUndefined();
  });
});

/** A made-up scene of soft shapes, seen from `shift` pixels to the side. */
function picture(width: number, height: number, shift = 0, soft = 1) {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width + shift,
        v = y / height;
      const light =
        120 +
        60 * Math.sin(u * 23 + 5 * Math.sin(v * 9)) * Math.cos(v * 17 + u * 4) +
        (40 * Math.sin(u * 190) * Math.sin(v * 170)) / soft;
      rgba.set([light, light, light, 255], (y * width + x) * 4);
    }
  return grayOf(rgba, width, height);
}
const apart = (a: string, b: string) =>
  [...a].reduce(
    (sum, digit, i) =>
      sum +
      (parseInt(digit, 16) ^ parseInt(b[i], 16)).toString(2).replaceAll("0", "")
        .length,
    0,
  );

describe("how a photo looks", () => {
  it("stays the same at another size and changes with the viewpoint", () => {
    const look = lookOf(picture(640, 480));
    expect(look).toMatch(/^[0-9a-f]{64}$/);
    expect(apart(look, lookOf(picture(320, 240)))).toBeLessThan(20);
    expect(apart(look, lookOf(picture(640, 480, 0.1)))).toBeGreaterThan(40);
  });
  it("is measured for the smallest photos too", () => {
    const dot = picture(1, 1);
    expect(lookOf(dot)).toMatch(/^[0-9a-f]{64}$/);
    expect(sharpnessOf(dot)).toBe(0);
  });
  it("loses sharpness when detail is lost", () => {
    expect(sharpnessOf(picture(640, 480, 0, 8))).toBeLessThan(
      sharpnessOf(picture(640, 480)) / 4,
    );
  });
});
