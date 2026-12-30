import { ConvexError } from "convex/values";
import type { Doc } from "../../../convex/_generated/dataModel";

type Role = Doc<"memberships">["role"];
export type GuestRole = Exclude<Role, "owner">;

/** Roles in the words people see. */
export const roleWords: Record<Role, string> = {
  owner: "Owner",
  editor: "Can add memories",
  viewer: "Can only look",
};

/** The backend's own reason when it gave one, else the fallback. */
export function reason(error: unknown, fallback: string) {
  return error instanceof ConvexError && typeof error.data === "string"
    ? error.data.replace(/([^.])$/, "$1.")
    : fallback;
}

export const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
  });
