"use client";
import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";

export type RoomIds = {
  workspaceId: Id<"workspaces">;
  versionId: Id<"worldVersions">;
};

/** Search by meaning. It is off until the owner of the room turns it on. */
export function useMeaningSearch(
  room: RoomIds | null | undefined,
  notes: Doc<"memories">[] | undefined,
) {
  const state = useQuery(
    api.search.state,
    room ? { workspaceId: room.workspaceId } : "skip",
  );
  const enable = useMutation(api.search.setEnabled),
    retry = useMutation(api.search.retry),
    search = useAction(api.searchProvider.search);
  const [found, setFound] = useState<Doc<"memories">[] | null>(null),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);

  return {
    state,
    busy,
    message,
    /** Null until a search ran. Leaves out notes that changed or left since. */
    found:
      found?.filter((note) =>
        notes?.some(
          (current) =>
            current._id === note._id &&
            (current.revision ?? 0) === (note.revision ?? 0),
        ),
      ) ?? null,
    clear() {
      setFound(null);
      setMessage("");
    },
    async toggle() {
      if (!room || !state) return;
      setBusy(true);
      setMessage("");
      try {
        await enable({ ...room, enabled: !state.enabled });
        setFound(null);
      } catch {
        setMessage("Could not change search settings.");
      } finally {
        setBusy(false);
      }
    },
    async retry() {
      if (room) await retry({ workspaceId: room.workspaceId });
    },
    async run(query: string) {
      if (!room) return;
      setBusy(true);
      setMessage("");
      try {
        const results = await search({ ...room, query });
        setFound(results);
        if (!results.length)
          setMessage(
            "Nothing found. Try different words, or wait a moment if you just added a memory.",
          );
      } catch {
        setMessage("Search is unavailable. Your memories are still saved.");
      } finally {
        setBusy(false);
      }
    },
  };
}
export type MeaningSearch = ReturnType<typeof useMeaningSearch>;
