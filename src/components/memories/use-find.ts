"use client";
import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { useRoomState, useVersions, type Version } from "../room/room-context";
import { titleOf } from "../timeline/eras";
import { byMeaning, byWords, typed } from "./answer";
import { byYear } from "./order";
import type { Note } from "./saved-memory";
import { useMeaningSearch, type RoomIds } from "./use-meaning-search";
import type { Place } from "./use-visit";

/** Reads well after "In". */
const placeName = (version: Version) =>
  version.scene ? titleOf(version) : "the stand-in lounge";

type Listed = Place & { text: string; memoryDate: string };

/**
 * Finding a memory in any scene of the room, by its words or by its meaning.
 * `notes` are the memories of the open scene, which is all that shows until
 * someone types. When one result is clearly the answer, `onAnswer` goes to it.
 */
export function useFind(
  room: RoomIds | null,
  notes: readonly Note[] | undefined,
  onAnswer: (place: Place) => void,
) {
  const { panel } = useRoomState();
  const versions = useVersions();
  const meaning = useMeaningSearch(room);
  const [filter, setFilter] = useState("");
  const question = filter.trim();
  const everywhere = useQuery(
    api.search.notes,
    room && (panel === "find" || question)
      ? { workspaceId: room.workspaceId }
      : "skip",
  );
  const all: Listed[] = useMemo(
    () => byYear<Listed>((question ? everywhere : undefined) ?? notes ?? []),
    [everywhere, notes, question],
  );
  const { answer } = meaning;
  const canAsk = !!meaning.state?.enabled;

  const { list, note } = useMemo(() => {
    if (!question) return { list: all, note: "" };
    if (Array.isArray(answer) && answer.length) {
      const { notes: list, clear, missingYear } = byMeaning(answer, question);
      return {
        list,
        note: missingYear
          ? `Nothing close in meaning is dated ${missingYear}. These are from other times.`
          : clear
            ? "Closest in meaning first."
            : list.length > 1
              ? "More than one could be what you mean. Pick one."
              : "This is the closest, but it may not be what you mean.",
      };
    }
    if (answer) {
      const { notes: list } = byWords(all, question);
      const failed = answer === "failed";
      return {
        list,
        note: list.length
          ? `${failed ? "Search by meaning is not answering." : "Nothing is close in meaning."} These share words with your question.`
          : failed
            ? "Search by meaning is not answering, and no memory has these words. Your memories are safe."
            : "No memory in this room answers that.",
      };
    }
    const { notes: list, exact } = typed(all, question);
    return {
      list,
      note: exact
        ? ""
        : [
            list.length
              ? "No exact match. These share words with it."
              : "No memory has these words.",
            canAsk ? "Press Ask to search by meaning." : "",
          ]
            .join(" ")
            .trim(),
    };
  }, [all, answer, question, canAsk]);

  return {
    meaning,
    canAsk,
    filter,
    question,
    /** What the panel says about the list. Empty when it speaks for itself. */
    note:
      note && canAsk && !list.length && answer && meaning.state?.pending
        ? `${note} The latest changes are still being added to search.`
        : note,
    list: list.map((item) => {
      const scene =
        item.versionId === room?.versionId
          ? undefined
          : versions?.find(({ _id }) => _id === item.versionId);
      return { ...item, id: item._id, scene: scene && placeName(scene) };
    }),
    type(next: string) {
      setFilter(next);
      meaning.clear();
    },
    async submit() {
      if (!question) return;
      const words = typed(all, question);
      let best: { notes: Listed[]; clear: boolean } = words;
      if (canAsk) {
        const result = await meaning.ask(question);
        if (!result) return;
        // Word matches only stand in for an answer, so they are never opened.
        best = Array.isArray(result)
          ? byMeaning(result, question)
          : { notes: [], clear: false };
      }
      if (best.clear) onAnswer(best.notes[0]);
    },
  };
}
