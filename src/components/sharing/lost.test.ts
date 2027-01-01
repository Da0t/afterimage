import { expect, it } from "vitest";
import { lostInWords, roomLostInWords } from "./lost";

const none = {
  scenes: 1,
  memories: 0,
  byOthers: 0,
  recordings: 0,
  messages: 0,
  otherPeople: 0,
  most: 100,
};

it("says what goes with a scene, and how much of it is other people's", () => {
  expect(lostInWords(none)).toBe("");
  expect(lostInWords({ ...none, memories: 1 })).toBe("1 memory");
  expect(lostInWords({ ...none, memories: 2, byOthers: 2 })).toBe(
    "2 memories by other people",
  );
  expect(
    lostInWords({
      ...none,
      memories: 100,
      byOthers: 4,
      recordings: 1,
      messages: 2,
    }),
  ).toBe(
    "100 or more memories (4 by other people), 1 recording and 2 unplaced messages",
  );
});

it("says what goes with a room, and who loses access", () => {
  expect(roomLostInWords(none)).toBe("Its 1 scene and all photos are deleted.");
  expect(
    roomLostInWords({ ...none, scenes: 2, memories: 3, otherPeople: 1 }),
  ).toBe(
    "Its 2 scenes and all photos are deleted, with 3 memories. The other person in it loses access right away.",
  );
  expect(roomLostInWords({ ...none, otherPeople: 2 })).toContain(
    "The 2 other people in it lose access",
  );
});
