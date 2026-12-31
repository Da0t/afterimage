import { expect, it } from "vitest";
import { called, changeInWords, starting } from "./people";

const ana = { name: "Ana", you: false };
const me = { name: "Rosa", you: true };
const unnamed = { name: null, you: false };

it("names people, and says you to the reader", () => {
  expect([ana, me, unnamed].map(called)).toEqual([
    "Ana",
    "you",
    "someone without a name",
  ]);
  expect([ana, me, unnamed].map(starting)).toEqual([
    "Ana",
    "You",
    "Someone without a name",
  ]);
});

it("says who did what to whose memory", () => {
  const say = changeInWords;
  expect(say({ action: "correction suggested", actor: ana, about: me })).toBe(
    "Ana suggested a correction to your memory",
  );
  expect(say({ action: "correction accepted", actor: me, about: ana })).toBe(
    "You accepted Ana’s correction",
  );
  expect(say({ action: "correction accepted", actor: me, about: null })).toBe(
    "You accepted your own correction",
  );
  expect(say({ action: "deleted", actor: me, about: unnamed })).toBe(
    "You deleted someone’s memory",
  );
  expect(say({ action: "corrected", actor: ana, about: null })).toBe(
    "Ana corrected their own memory",
  );
});
