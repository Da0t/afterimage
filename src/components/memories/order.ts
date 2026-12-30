type Dated = { memoryDate: string };

/** The first year in a date someone typed, such as 1998 in "Christmas 1998". */
export function yearOf({ memoryDate }: Dated) {
  const year = memoryDate.match(/\b(1[89]|20)\d\d\b/)?.[0];
  return year ? Number(year) : null;
}

/** Oldest first. Memories without a year keep their order at the end. */
export function byYear<T extends Dated>(notes: readonly T[]) {
  return [...notes].sort(
    (a, b) => (yearOf(a) ?? Infinity) - (yearOf(b) ?? Infinity) || 0,
  );
}

export function matching<T extends Dated & { text: string }>(
  notes: readonly T[],
  filter: string,
) {
  const words = filter.trim().toLowerCase();
  return notes.filter((note) =>
    `${note.text} ${note.memoryDate}`.toLowerCase().includes(words),
  );
}
