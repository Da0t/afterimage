import type { Doc, Id } from "../../../convex/_generated/dataModel";

type Account = Pick<Doc<"memories">, "_id" | "accountOfMemoryId">;

/** Accounts of one moment share this. It is the ID of the first account. */
export const momentOf = (note: Account): Id<"memories"> =>
  note.accountOfMemoryId ?? note._id;

/** What other people remember about the same moment, in the order they told it. */
export const otherAccounts = <T extends Account & { _creationTime: number }>(
  note: T,
  notes: readonly T[],
) =>
  notes
    .filter(
      (other) => other._id !== note._id && momentOf(other) === momentOf(note),
    )
    .sort((a, b) => a._creationTime - b._creationTime);

/**
 * One memory for each moment. Accounts of a moment share a spot in the room, so
 * only one of them can be marked there: the open one, or else the first told.
 */
export function onePerMoment<T extends Account>(
  notes: readonly T[],
  selectedId: string,
) {
  const chosen = new Map<string, T>();
  for (const note of notes) {
    const moment = momentOf(note);
    if (
      !chosen.has(moment) ||
      note._id === selectedId ||
      (note._id === moment && chosen.get(moment)!._id !== selectedId)
    )
      chosen.set(moment, note);
  }
  return [...chosen.values()];
}

/** The next memory of another moment, or none when there is only one moment. */
export function nextMoment<T extends Account>(
  note: T,
  notes: readonly T[],
): T | undefined {
  const at = notes.findIndex(({ _id }) => _id === note._id);
  return [...notes.slice(at + 1), ...notes.slice(0, Math.max(at, 0))].find(
    (other) => momentOf(other) !== momentOf(note),
  );
}
