"use client";
import { useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Found } from "../../../convex/search";

export type RoomIds = {
  workspaceId: Id<"workspaces">;
  versionId: Id<"worldVersions">;
};

/** What came of a question. "failed" means the service did not answer. */
type Answer = Found[] | "failed";

/** Search by meaning. It is off until the owner of the room turns it on. */
export function useMeaningSearch(room: RoomIds | null) {
  const workspaceId = room?.workspaceId;
  const state = useQuery(
    api.search.state,
    workspaceId ? { workspaceId } : "skip",
  );
  const enable = useMutation(api.search.setEnabled),
    retry = useMutation(api.search.retry),
    search = useAction(api.searchProvider.search);
  const [answer, setAnswer] = useState<Answer | null>(null),
    [problem, setProblem] = useState(""),
    [asking, setAsking] = useState(false),
    [changing, setChanging] = useState(false);
  /** Changes with every question, so a late answer to an old one is dropped. */
  const latest = useRef(0);

  // A result that is corrected or deleted meanwhile leaves the screen at once.
  const current = useQuery(
    api.search.found,
    workspaceId && Array.isArray(answer) && answer.length
      ? {
          workspaceId,
          hits: answer.map(({ _id, revision, score }) => ({
            memoryId: _id,
            revision,
            score,
          })),
        }
      : "skip",
  );

  function clear() {
    latest.current++;
    setAnswer(null);
    setAsking(false);
  }
  return {
    state,
    asking,
    changing,
    problem,
    /** Null until a question was answered. */
    answer: Array.isArray(answer) ? (current ?? answer) : answer,
    clear,
    /** Resolves to the answer, or null when another question took its place. */
    async ask(query: string): Promise<Answer | null> {
      if (!workspaceId) return null;
      const ticket = ++latest.current;
      setAsking(true);
      const result = await search({ workspaceId, query }).catch(
        () => "failed" as const,
      );
      if (ticket !== latest.current) return null;
      setAnswer(result);
      setAsking(false);
      return result;
    },
    async toggle() {
      if (!workspaceId || !state) return;
      setChanging(true);
      setProblem("");
      try {
        await enable({ workspaceId, enabled: !state.enabled });
        clear();
      } catch {
        setProblem("Could not change search settings.");
      } finally {
        setChanging(false);
      }
    },
    async retry() {
      if (!workspaceId) return;
      setProblem("");
      await retry({ workspaceId }).catch(() =>
        setProblem("Could not try again. Check your connection."),
      );
    },
  };
}
export type MeaningSearch = ReturnType<typeof useMeaningSearch>;
