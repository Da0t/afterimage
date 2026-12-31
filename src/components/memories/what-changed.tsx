"use client";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { changeInWords, onDay } from "./people";
import type { Place } from "./use-visit";

/** The latest changes in the room, newest first. */
export default function WhatChanged({
  workspaceId,
  onVisit,
}: {
  workspaceId: Id<"workspaces">;
  onVisit: (place: Place) => void;
}) {
  const changes = useQuery(api.activity.list, { workspaceId });
  if (!changes?.length)
    return (
      <p role="status" className="hint">
        {changes ? "Nothing has changed since this record began." : "Opening…"}
      </p>
    );
  return (
    <ol className="changes">
      {changes.map(({ _id, memory, at, ...change }) => (
        <li key={_id}>
          <p>
            {changeInWords(change)} <span className="hint">{onDay(at)}</span>
          </p>
          {memory ? (
            <button className="quiet" onClick={() => onVisit(memory)}>
              <span>{memory.opening}</span>
            </button>
          ) : (
            change.action !== "deleted" && (
              <p className="hint">That memory was deleted later.</p>
            )
          )}
        </li>
      ))}
    </ol>
  );
}
