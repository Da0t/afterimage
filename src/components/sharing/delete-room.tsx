"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import { roomLostInWords } from "./lost";
import type { Room } from "./rooms";
import { reason } from "./words";

/** Deletes the open room for everyone, after saying what goes with it. */
export default function DeleteRoom({
  room,
  onDelete,
}: {
  room: Room;
  onDelete: () => Promise<void>;
}) {
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const contents = useQuery(
    api.erase.contents,
    confirm ? { workspaceId: room.workspaceId } : "skip",
  );
  // It opens at the bottom of the panel, where the buttons would be cut off.
  const section = useRef<HTMLElement>(null);
  const asking = !!contents;
  useEffect(() => {
    if (asking) section.current?.scrollIntoView({ block: "nearest" });
  }, [asking]);
  return (
    <section className="delete-room" ref={section}>
      {confirm ? (
        <>
          <h3>Delete {room.name} for everyone?</h3>
          <p role="status">
            {contents
              ? `${roomLostInWords(contents)} This cannot be undone.`
              : "Looking at what is in it…"}
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy || !contents}
              onClick={async () => {
                setBusy(true);
                setProblem("");
                try {
                  await onDelete();
                } catch (error) {
                  setProblem(
                    reason(error, "Could not delete the room. Try again."),
                  );
                  setBusy(false);
                }
              }}
            >
              {busy ? "Deleting…" : "Delete permanently"}
            </button>
            <button
              autoFocus
              disabled={busy}
              onClick={() => {
                setProblem("");
                setConfirm(false);
              }}
            >
              Keep it
            </button>
          </div>
        </>
      ) : (
        <button className="quiet" onClick={() => setConfirm(true)}>
          Delete this room
        </button>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </section>
  );
}
