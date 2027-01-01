import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";
import { count } from "../memories/people";

export type Contents = FunctionReturnType<typeof api.erase.contents>;

/** What people put in a room or a scene. Empty when they put nothing in it. */
export function lostInWords({
  memories,
  byOthers,
  recordings,
  messages,
  most,
}: Pick<
  Contents,
  "memories" | "byOthers" | "recordings" | "messages" | "most"
>) {
  const some = (n: number, one: string, many: string) =>
    n >= most ? `${most} or more ${many}` : `${n} ${n === 1 ? one : many}`;
  const others =
    byOthers === 0
      ? ""
      : byOthers === memories
        ? " by other people"
        : ` (${byOthers} by other people)`;
  const parts = [
    memories && some(memories, "memory", "memories") + others,
    recordings && some(recordings, "recording", "recordings"),
    messages && some(messages, "unplaced message", "unplaced messages"),
  ].filter((part) => part !== 0);
  return [parts.slice(0, -1).join(", "), parts.at(-1)]
    .filter(Boolean)
    .join(" and ");
}

/** Everything a room loses, for the question before it is deleted. */
export function roomLostInWords(contents: Contents) {
  const inside = lostInWords(contents);
  const people = contents.otherPeople;
  return [
    `Its ${count(contents.scenes, "scene")} and all photos are deleted${inside && `, with ${inside}`}.`,
    people > 0 &&
      `${people === 1 ? "The other person" : `The ${people} other people`} in it lose${people === 1 ? "s" : ""} access right away.`,
  ]
    .filter(Boolean)
    .join(" ");
}
