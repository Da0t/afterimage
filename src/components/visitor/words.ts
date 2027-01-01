import { count } from "../memories/people";

/** "1 room and 2 memories", leaving out what there is none of. */
export const amount = (rooms: number, memories: number) =>
  [
    rooms ? count(rooms, "room") : "",
    memories === 1 ? "1 memory" : memories ? `${memories} memories` : "",
  ]
    .filter(Boolean)
    .join(" and ");
