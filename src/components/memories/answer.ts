import { matching, yearOf } from "./order";

/**
 * How far ahead the best result must be before the view moves by itself. Closer
 * than this, a person chooses. Results start at 0.3, so a lone one needs 0.4.
 */
const CLEAR_LEAD = 0.1;
const LEAST_SIMILAR = 0.3;

type Dated = { text: string; memoryDate: string };
type Ranked<T> = { notes: T[]; clear: boolean };

/**
 * Orders results by meaning. A year in the question goes before closeness, and
 * a memory of another year is never the clear answer to it.
 */
export function byMeaning<T extends Dated & { score: number }>(
  hits: readonly T[],
  question: string,
): Ranked<T> & { missingYear?: number } {
  const year = yearOf({ memoryDate: question });
  const inYear = (hit: T) => year !== null && yearOf(hit) === year;
  const notes = [...hits].sort(
    (a, b) => Number(inYear(b)) - Number(inYear(a)) || b.score - a.score,
  );
  const [first, second] = notes;
  if (!first) return { notes, clear: false };
  if (year !== null && !inYear(first))
    return { notes, clear: false, missingYear: year };
  const rival =
    second && inYear(second) === inYear(first) ? second.score : LEAST_SIMILAR;
  return { notes, clear: first.score - rival >= CLEAR_LEAD };
}

/** Words that say nothing about which memory is meant. */
const EMPTY = new Set(
  "a about after all also am an and any are as at be been before but by can could did do does for from had has have he her here him his how i if in into is it its just let me my of on or our out over she show so some take tell that the their them then there these they thing things this those to under up us was we went were what when where which who whose why will with would you your happen happened memory memories find remember room".split(
    " ",
  ),
);
/** Enough to match "opened" to "open" and "dogs" to "dog". English only. */
const stem = (word: string) => {
  const short = word.replace(/(?:ies|ing|ed|es|(?<!s)s|e|y)$/, "");
  return short.length >= 3 ? short : word;
};
const wordsOf = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * Finds memories that share words with a question. The rarer a word is in this
 * room, the more it counts. It never guesses at meaning.
 */
export function byWords<T extends Dated>(
  notes: readonly T[],
  question: string,
): Ranked<T> {
  const asked = [
    ...new Set(
      wordsOf(question)
        .filter((word) => !EMPTY.has(word))
        .map(stem),
    ),
  ];
  const texts = notes.map(
    (note) => new Set(wordsOf(`${note.text} ${note.memoryDate}`).map(stem)),
  );
  const weights = asked.map((word) => {
    const holders = texts.filter((text) => text.has(word)).length;
    return Math.log(1 + notes.length / Math.max(1, holders));
  });
  const scored = notes
    .map((note, i) => {
      const shared = asked.map((word) => texts[i].has(word));
      return {
        note,
        score: weights.reduce((sum, w, j) => sum + (shared[j] ? w : 0), 0),
        whole: shared.every(Boolean),
      };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  return {
    notes: scored.map(({ note }) => note),
    // Only when one memory holds every word, and no other does.
    clear: !!scored[0]?.whole && !scored[1]?.whole,
  };
}

/** What typing finds, before anyone asks about meaning. */
export function typed<T extends Dated>(notes: readonly T[], filter: string) {
  const exact = matching(notes, filter);
  return exact.length
    ? { notes: exact, clear: exact.length === 1, exact: true }
    : { ...byWords(notes, filter), exact: false };
}
