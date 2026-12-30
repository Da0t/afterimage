import type { Id } from "../../../convex/_generated/dataModel";

/** One entry per person, because a family may share a computer. */
const key = (userId: string) => `afterimage:room:${userId}`;

/** The room this person had open last. They may have lost access since. */
export function lastRoom(userId: string) {
  try {
    return localStorage.getItem(key(userId)) as Id<"workspaces"> | null;
  } catch {
    return null;
  }
}
export function keepLastRoom(userId: string, id: Id<"workspaces"> | null) {
  try {
    if (id) localStorage.setItem(key(userId), id);
    else localStorage.removeItem(key(userId));
  } catch {
    // Without storage, the default room opens next time.
  }
}
