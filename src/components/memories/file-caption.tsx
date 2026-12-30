"use client";
import { useRoomState } from "../room/room-context";

/** The caption while someone's own scene file is open. It cannot hold memories yet. */
export default function FileCaption() {
  const { status, showStudy } = useRoomState();
  return (
    <section className="words opening" data-covers aria-label="Your scene">
      <h1>{status}</h1>
      <p>
        Memories can only be saved in the lounge for now, not in files you open.
      </p>
      <div className="actions">
        <button onClick={showStudy}>Back to the lounge</button>
      </div>
    </section>
  );
}
