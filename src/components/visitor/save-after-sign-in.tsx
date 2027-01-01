"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useConvex } from "convex/react";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { reportFailure } from "@/lib/report-failure";
import { useRoomState } from "../room/room-context";
import { sendFile } from "../scenes/files";
import { carryOver, type Carried } from "./carry-over";
import { LOUNGE, takeAskedToSave } from "./store";
import { amount } from "./words";

/**
 * After signing in, moves what someone made before into their own private room.
 * It starts by itself only for a new account that asked for it. Otherwise it
 * asks: the work may be someone else's, and their room may be shared already.
 */
export default function SaveAfterSignIn({
  isNew,
  children,
}: {
  /** They have no room yet. Undefined while that is unknown. */
  isNew?: boolean;
  /** What to show when there is nothing to move. */
  children: ReactNode;
}) {
  const { visitor, photoRooms, choose, closeFile, openPanel } = useRoomState();
  const { found, memories, dropMemory } = visitor;
  const client = useConvex();
  const { getAccessToken } = useAccessToken();
  const [progress, setProgress] = useState("");
  const [moved, setMoved] = useState<Carried | null>(null);
  const [failed, setFailed] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  // Rooms made since signing in have their own button.
  const rooms = photoRooms.rooms.filter(({ id }) =>
    found.rooms.some((room) => room.id === id),
  );
  const left = amount(rooms.length, memories.length);

  /** Also keeps the other button that stores rooms from starting meanwhile. */
  function tell(words: string) {
    setProgress(words);
    photoRooms.setKeeping(words);
  }
  async function move() {
    setFailed(false);
    setMoved(null);
    tell("Saving…");
    try {
      const done = await carryOver({
        workspaceId: null,
        rooms,
        memories,
        client,
        send: (workspaceId, kind, file, onProgress) =>
          sendFile(workspaceId, kind, file, getAccessToken, onProgress),
        onProgress: tell,
        onRoom: photoRooms.remove,
        onMemory: (id) => void dropMemory(id),
      });
      const opened =
        done.versions.get(found.openId ?? LOUNGE) ??
        [...done.versions.values()][0];
      choose({ workspaceId: done.workspaceId, versionId: opened });
      closeFile();
      setMoved(done);
    } catch {
      reportFailure("upload.failed", "save");
      setFailed(true);
    } finally {
      tell("");
    }
  }

  const asked = useRef(false);
  const known = photoRooms.restored && isNew !== undefined;
  useEffect(() => {
    if (!known || asked.current) return;
    asked.current = true;
    if (takeAskedToSave() && isNew && left) queueMicrotask(() => void move());
  });

  if (progress)
    return (
      <Words title="Saving what you made to your private room.">
        <p role="status">{progress}</p>
      </Words>
    );
  if (dismissed || (!left && !moved)) return children;
  const problems = failed
    ? ["Could not save. Check your connection and try again."]
    : (moved?.problems ?? []);
  if (moved && !problems.length)
    return (
      <Words title="Saved to your private room.">
        <p>
          {amount(moved.rooms, moved.memories)} moved here from this browser.
          Only people you invite can open your room.
        </p>
        <div className="actions">
          <button
            className="primary"
            onClick={() => {
              setDismissed(true);
              openPanel("people");
            }}
          >
            Invite someone
          </button>
          <button onClick={() => setDismissed(true)}>Look around</button>
        </div>
      </Words>
    );
  return (
    <Words
      title={
        problems.length
          ? "Not everything could be saved."
          : "You made something here before signing in."
      }
    >
      {problems.length > 0 && (
        <p role="alert" className="problem">
          {problems.join(" ")}
        </p>
      )}
      {deleting ? (
        <>
          <p>Delete {left} from this browser? This cannot be undone.</p>
          <div className="actions">
            <button
              className="danger"
              onClick={() => {
                for (const { id } of memories) void dropMemory(id);
                for (const { id } of rooms) photoRooms.remove(id);
                setDismissed(true);
              }}
            >
              Delete permanently
            </button>
            <button onClick={() => setDeleting(false)}>Keep</button>
          </div>
        </>
      ) : (
        <>
          <p>
            {left} {rooms.length + memories.length === 1 ? "is" : "are"} only in
            this browser.
            {!problems.length &&
              " If that was you, add it to your own room. Everyone in your room will see it."}
          </p>
          <div className="actions">
            <button className="primary" onClick={() => void move()}>
              {problems.length ? "Try again" : "Add to my room"}
            </button>
            <button onClick={() => setDismissed(true)}>Not now</button>
            <button className="quiet" onClick={() => setDeleting(true)}>
              Delete
            </button>
          </div>
        </>
      )}
    </Words>
  );
}

function Words({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      className="words opening"
      data-covers
      aria-label="What you made before signing in"
    >
      <h1>{title}</h1>
      {children}
    </section>
  );
}
