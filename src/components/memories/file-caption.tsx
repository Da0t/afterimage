"use client";
import { useRoomState } from "../room/room-context";

/** The caption while someone looks at a scene file of their own. */
export default function FileCaption({ canKeep }: { canKeep?: boolean }) {
  const { status, choice, closeFile, openPanel } = useRoomState();
  return (
    <section className="words opening" data-covers aria-label="Your scene">
      <h1>{status}</h1>
      <p>
        {canKeep
          ? "Only you can see it. Keep it in the room to write memories in it."
          : "Memories can only be written in a scene that is kept in a room."}
      </p>
      <div className="actions">
        {canKeep && (
          <button className="primary" onClick={() => openPanel("scenes")}>
            Keep it in the room
          </button>
        )}
        <button onClick={closeFile}>
          {choice.versionId ? "Back to the room" : "Back to the lounge"}
        </button>
      </div>
    </section>
  );
}
