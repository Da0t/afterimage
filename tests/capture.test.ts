import { expect, it } from "vitest";
import { captureProblem, checkCapture } from "../convex/lib/capture";
import { capture, photo } from "./photos";

const codes = (set: ReturnType<typeof capture>) =>
  checkCapture(set).findings.map(({ code }) => code);
const find = (set: ReturnType<typeof capture>, code: string) =>
  checkCapture(set).findings.find((finding) => finding.code === code);

it("finds nothing wrong with a good set", () => {
  expect(checkCapture(capture())).toEqual({ usable: true, findings: [] });
});

it("counts different views, not files", () => {
  expect(checkCapture(capture(7)).usable).toBe(false);
  expect(codes(capture(7))).toEqual(["too-few"]);
  expect(codes(capture(8))).toEqual(["few"]);
  expect(codes(capture(20))).toEqual([]);

  // Ten files, but three are copies: one exact, one smaller, one a burst.
  const set = capture(7);
  const nearly = (look: string) =>
    (parseInt(look[0], 16) ^ 7).toString(16) + look.slice(1);
  set.photos.unshift(
    { ...photo(0), name: "copy.jpg", width: undefined },
    photo(50, { name: "small.jpg", look: photo(1).look, width: 800 }),
    photo(51, { name: "burst.jpg", look: nearly(photo(2).look!), width: 4000 }),
  );
  expect(checkCapture(set).usable).toBe(false);
  expect(find(set, "repeats")?.photos).toEqual([
    "copy.jpg",
    "small.jpg",
    "burst.jpg",
  ]);
});

it("flags photos from different times", () => {
  const mixed = capture(24, (n) =>
    n < 10 ? { takenAt: `1998-07-04T10:${n + 10}` } : {},
  );
  expect(codes(mixed)).toEqual(["mixed-dates"]);
  expect(find(mixed, "mixed-dates")?.text).toContain(
    "2 different times: July 4, 1998 (10), December 29, 2026 (14).",
  );
  // The smaller group is named, because those are easiest to leave out.
  expect(find(mixed, "mixed-dates")?.photos).toEqual(
    mixed.photos.slice(0, 10).map(({ name }) => name),
  );
  // An evening that runs past midnight is one visit.
  expect(
    codes(
      capture(24, (n) =>
        n < 10
          ? { takenAt: `2026-12-29T23:${n + 40}` }
          : { takenAt: `2026-12-30T00:${n + 10}` },
      ),
    ),
  ).toEqual([]);
});

it("compares the recorded year with the one people gave", () => {
  const none = () => ({});
  expect(codes(capture(24, none, "Summer 1998"))).toEqual(["other-year"]);
  for (const said of ["before the move", "2020 to 2027", "2025 or 2026"])
    expect(codes(capture(24, none, said)), said).toEqual([]);
});

it("says what it could not tell", () => {
  const undated = capture(24, () => ({ takenAt: undefined }));
  expect(find(undated, "undated")).toMatchObject({ photos: [] });
  const partly = capture(24, (n) => (n ? {} : { takenAt: undefined }));
  expect(find(partly, "undated")?.photos).toEqual(["IMG_0.jpg"]);
  const unread = capture(24, (n) =>
    n
      ? {}
      : {
          look: undefined,
          width: undefined,
          height: undefined,
          sharpness: undefined,
        },
  );
  expect(codes(unread)).toEqual(["unread"]);
});

it("names small and blurry photos", () => {
  const set = capture(24, (n) =>
    n === 3 ? { width: 320, height: 480 } : n === 4 ? { sharpness: 20 } : {},
  );
  expect(find(set, "small")?.photos).toEqual(["IMG_3.jpg"]);
  expect(find(set, "blurry")?.photos).toEqual(["IMG_4.jpg"]);
});

it("refuses measurements that make no sense", () => {
  expect(captureProblem(capture())).toBeNull();
  for (const bad of [
    capture(0),
    capture(101),
    capture(8, () => ({}), " "),
    capture(8, () => ({ sha256: "no" })),
    capture(8, () => ({ look: "zz" })),
    capture(8, () => ({ width: Infinity })),
    capture(8, () => ({ takenAt: "2026-99-99T00:00" })),
    capture(8, () => ({ name: "x".repeat(201) })),
  ])
    expect(captureProblem(bad)).not.toBeNull();
});
