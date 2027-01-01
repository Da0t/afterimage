import { expect, test } from "vitest";
import { byMeaning, byWords, typed } from "./answer";
import { examples } from "./examples";

const hit = (text: string, memoryDate: string, score: number) => ({
  text,
  memoryDate,
  score,
});
const texts = ({ notes }: { notes: { text: string }[] }) =>
  notes.map(({ text }) => text);

test("moves only when one memory is well ahead", () => {
  const presents = [hit("a", "1998", 0.68), hit("b", "2015", 0.7)];
  const close = byMeaning(presents, "Where did we open presents?");
  expect(texts(close)).toEqual(["b", "a"]);
  expect(close.clear).toBe(false);
  expect(
    byMeaning([hit("a", "", 0.72), hit("b", "", 0.62)], "grandma").clear,
  ).toBe(true);
  // One weak result is not an answer.
  expect(byMeaning([hit("a", "", 0.62)], "wall").clear).toBe(false);
  // What the hosted service gave the right memory, alone above the limit.
  expect(byMeaning([hit("dog", "", 0.6704)], "puppy nap").clear).toBe(true);
  expect(byMeaning([], "treasure")).toEqual({ notes: [], clear: false });
});

test("lets a year in the question decide between two close memories", () => {
  const presents = [hit("b", "Christmas 2015", 0.72), hit("a", "1998", 0.68)];
  const answer = byMeaning(presents, "Where did we open presents in 1998?");
  expect(texts(answer)).toEqual(["a", "b"]);
  expect(answer.clear).toBe(true);
  // The wrong year is offered, but never gone to.
  expect(byMeaning([presents[0]], "presents in 1998")).toMatchObject({
    clear: false,
    missingYear: 1998,
  });
});

const room = [
  { text: "We opened presents by the window.", memoryDate: "Christmas 1998" },
  { text: "Grandma left the window open all winter.", memoryDate: "1994" },
  { text: "The dogs slept here.", memoryDate: "Unknown" },
];

test("finds the words of a question, whatever their ending", () => {
  const presents = byWords(room, "Where did we open presents?");
  expect(texts(presents)).toEqual([room[0].text, room[1].text]);
  expect(presents.clear).toBe(true);
  expect(texts(byWords(room, "where did the dog sleep"))).toEqual([
    room[2].text,
  ]);
  expect(byWords(room, "the window").clear).toBe(false);
  expect(byWords(room, "Where did we bury the treasure?").notes).toEqual([]);
  // A question of only common words finds nothing, not everything.
  expect(byWords(room, "where was it").notes).toEqual([]);
});

test("does not call part of an answer clear", () => {
  const wedding = byWords(room, "presents at the wedding");
  expect(texts(wedding)).toEqual([room[0].text]);
  expect(wedding.clear).toBe(false);
});

test("looks for the exact phrase before single words", () => {
  expect(typed(room, "")).toMatchObject({ exact: true, clear: false });
  expect(typed(room, "by the win")).toMatchObject({ exact: true, clear: true });
  expect(typed(examples, "Where did grandma sit?")).toMatchObject({
    exact: false,
    clear: true,
    notes: [examples[0]],
  });
});
