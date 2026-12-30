import { expect, test } from "vitest";
import { byYear, matching, yearOf } from "./order";

const note = (text: string, memoryDate: string) => ({ text, memoryDate });

test("finds a year inside the words people type", () => {
  expect(yearOf(note("", "Christmas 1998"))).toBe(1998);
  expect(yearOf(note("", "2003 or 2004"))).toBe(2003);
  expect(yearOf(note("", "Unknown"))).toBeNull();
  expect(yearOf(note("", "Apartment 12045"))).toBeNull();
});

test("puts the oldest first and undated memories last, in order", () => {
  const notes = [
    note("a", "Unknown"),
    note("b", "Summer 2003"),
    note("c", ""),
    note("d", "Around 1994"),
  ];
  expect(byYear(notes).map((n) => n.text)).toEqual(["d", "b", "a", "c"]);
});

test("matches words or dates in any case", () => {
  const notes = [note("The tree", "1998"), note("The radio", "Around 1994")];
  expect(matching(notes, "TREE")).toHaveLength(1);
  expect(matching(notes, " 1994 ")[0].text).toBe("The radio");
  expect(matching(notes, "")).toHaveLength(2);
});
