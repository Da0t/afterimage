import { describe, expect, it } from "vitest";
import type { Version } from "../room/room-context";
import { erasOf, inOrder, oldestFirst, photoErasOf } from "./eras";

const version = (
  _id: string,
  approximateDate: string | null,
  changes: object = {},
) =>
  ({
    _id,
    approximateDate,
    eraLabel: approximateDate ?? "Undated synthetic study",
    scene: { assetId: _id },
    hasMemories: false,
    ...changes,
  }) as unknown as Version;
const lounge = (changes = {}) =>
  version("lounge", null, { scene: null, ...changes });
const ids = (list: { id: string }[]) => list.map(({ id }) => id);

describe("scenes on the line of years", () => {
  it("orders them by year, then by month or season, with unknown dates last", () => {
    const dates = [
      "No idea",
      "Christmas 1998",
      "2024",
      "Summer 1998",
      "Around 1970",
      "March 1998",
    ];
    expect(
      inOrder(dates.map((date) => version(date, date))).map(({ _id }) => _id),
    ).toEqual([
      "Around 1970",
      "March 1998",
      "Summer 1998",
      "Christmas 1998",
      "2024",
      "No idea",
    ]);
  });

  it("shows the lounge only while it is open or holds memories", () => {
    const scans = [version("b", "2024"), version("a", "1998")];
    expect(ids(erasOf([lounge(), ...scans], "a"))).toEqual(["a", "b"]);
    expect(ids(erasOf([lounge(), ...scans], "lounge"))).toContain("lounge");
    expect(
      ids(erasOf([lounge({ hasMemories: true }), ...scans], "a")),
    ).toContain("lounge");
    // A room without a scan of its own has nothing to switch between.
    expect(erasOf([lounge()], "lounge")).toEqual([]);
  });
});

describe("rooms made from photos on the line of years", () => {
  const made = (id: string, date: string) => ({ id, date });

  it("puts the oldest first and rooms without a year last", () => {
    const rooms = [made("c", ""), made("b", "2001"), made("a", "Around 1988")];
    expect(ids(oldestFirst(rooms))).toEqual(["a", "b", "c"]);
    expect(photoErasOf(rooms, false).map(({ title }) => title)).toEqual([
      "Around 1988",
      "2001",
      "No year",
    ]);
  });

  it("has nothing to show until there are two places to go", () => {
    expect(photoErasOf([], true)).toEqual([]);
    expect(photoErasOf([made("a", "1988")], false)).toEqual([]);
    expect(ids(photoErasOf([made("a", "1988")], true))).toEqual([
      "a",
      "lounge",
    ]);
  });
});
