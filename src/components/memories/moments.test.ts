import { expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { nextMoment, onePerMoment, otherAccounts } from "./moments";

const note = (id: string, of?: string, _creationTime = 0) => ({
  _id: id as Id<"memories">,
  accountOfMemoryId: of as Id<"memories"> | undefined,
  _creationTime,
});
const second = note("second", "chair", 2),
  third = note("third", "chair", 3),
  chair = note("chair", undefined, 1),
  table = note("table");
const notes = [third, table, second, chair];
const ids = (list: { _id: string }[]) => list.map(({ _id }) => _id);

it("finds the other accounts from any of them, first told first", () => {
  expect(ids(otherAccounts(chair, notes))).toEqual(["second", "third"]);
  expect(ids(otherAccounts(third, notes))).toEqual(["chair", "second"]);
  expect(otherAccounts(table, notes)).toEqual([]);
});

it("marks each moment once, with the open account when there is one", () => {
  expect(ids(onePerMoment(notes, ""))).toEqual(["chair", "table"]);
  expect(ids(onePerMoment(notes, "second"))).toEqual(["second", "table"]);
  // A search can leave out the first account.
  expect(ids(onePerMoment([third], ""))).toEqual(["third"]);
});

it("goes on to another moment", () => {
  expect(nextMoment(chair, notes)?._id).toBe("table");
  expect(nextMoment(table, notes)?._id).toBe("second");
  expect(nextMoment(chair, [chair, second])).toBeUndefined();
});
