import { yearOf } from "../memories/order";
import type { Version } from "../room/room-context";
import { LOUNGE } from "../visitor/store";

/** A room at one time, as the line of years shows it. */
export type Era = { id: string; title: string; memoryDate: string };

/** Rooms are made with a version that shows the built-in lounge. */
export const titleOf = (version: Pick<Version, "scene" | "eraLabel">) =>
  version.scene ? version.eraLabel : "Stand-in lounge";

const SEASONS = [
  /\b(jan|new year)/i,
  /\b(feb|winter)/i,
  /\bmar/i,
  /\b(apr|spring|easter)/i,
  /\bmay\b/i,
  /\bjune?\b/i,
  /\b(july?|summer)\b/i,
  /\baug/i,
  /\bsep/i,
  /\b(oct|autumn|fall\b)/i,
  /\bnov/i,
  /\b(dec|christmas)/i,
];
/** Orders two scenes of one year, when the words name a month or a season. */
const monthOf = (date: string) =>
  SEASONS.findIndex((words) => words.test(date));

/** Oldest first, then those without a year in the order they were added. */
export function inOrder<T extends Pick<Version, "approximateDate">>(
  versions: readonly T[],
) {
  const when = (version: T) => {
    const memoryDate = version.approximateDate ?? "";
    const year = yearOf({ memoryDate });
    return year === null ? Infinity : year + (monthOf(memoryDate) + 1) / 13;
  };
  return [...versions].sort((a, b) => {
    const [first, second] = [when(a), when(b)];
    return first === second ? 0 : first - second;
  });
}

type Dated = { date: string };
/** Rooms made from photos, in the order of inOrder. */
export const oldestFirst = <T extends Dated>(rooms: readonly T[]) =>
  inOrder(rooms.map((room) => ({ room, approximateDate: room.date }))).map(
    ({ room }) => room,
  );

/** The same for rooms made from photos, with the lounge at the end if asked for. */
export function photoErasOf(
  rooms: readonly (Dated & { id: string })[],
  withLounge: boolean,
): Era[] {
  const stops = oldestFirst(rooms).map(({ id, date }) => ({
    id,
    title: date.trim() || "No year",
    memoryDate: date,
  }));
  if (withLounge && stops.length)
    stops.push({ id: LOUNGE, title: "Lounge", memoryDate: "" });
  return stops.length > 1 ? stops : [];
}

/**
 * The stops worth showing: every stored scene, and the lounge while it is open
 * or holds memories. One stop is no choice, so it is not shown alone.
 */
export function erasOf(versions: readonly Version[], openId: string): Era[] {
  const stops = inOrder(versions).filter(
    (version) => version.scene || version.hasMemories || version._id === openId,
  );
  if (!stops.some((version) => version.scene)) return [];
  return stops.map((version) => ({
    id: version._id,
    title: titleOf(version),
    memoryDate: version.approximateDate ?? "",
  }));
}
