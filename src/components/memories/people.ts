import type { FunctionReturnType } from "convex/server";
import type { api } from "../../../convex/_generated/api";

export type Person = { name: string | null; you: boolean };
export type Change = FunctionReturnType<typeof api.activity.list>[number];

/** For the middle of a sentence. */
export const called = ({ name, you }: Person) =>
  you ? "you" : (name ?? "someone without a name");
/** For the start of a sentence. */
export const starting = (person: Person) => {
  const word = called(person);
  return person.name && !person.you
    ? word
    : word[0].toUpperCase() + word.slice(1);
};
const whose = (person: Person) =>
  person.you ? "your" : person.name ? `${person.name}’s` : "someone’s";
const own = (person: Person) => (person.you ? "your own" : "their own");

/** One line of the record. Without another person, the actor did it to their own. */
export function changeInWords({
  action,
  actor,
  about,
}: Pick<Change, "action" | "actor" | "about">) {
  const theirs = about ? whose(about) : own(actor);
  const did = {
    added: "added a memory",
    corrected: `corrected ${own(actor)} memory`,
    deleted: about ? `deleted ${theirs} memory` : "deleted a memory",
    "told differently": `told ${theirs} memory differently`,
    "photo added": "added a photo to a memory",
    "photo removed": `removed a photo from ${theirs} memory`,
    "correction suggested": `suggested a correction to ${theirs} memory`,
    "correction taken back": `took back a correction to ${theirs} memory`,
    "correction accepted": `accepted ${theirs} correction`,
    "correction declined": `declined ${theirs} correction`,
  }[action];
  return `${starting(actor)} ${did}`;
}

export const onDay = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { dateStyle: "medium" });

export const count = (n: number, thing: string) =>
  `${n} ${thing}${n === 1 ? "" : "s"}`;
