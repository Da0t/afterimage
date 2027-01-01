"use client";
import { useState } from "react";
import { useRoomState } from "./room-context";

/** Straightens an opened file and chooses where it opens. */
export default function ArrangeScene() {
  const {
    mode,
    openPanel,
    setStartView,
    turnOver,
    leveling,
    beginLeveling,
    canUndoTurn,
    undoTurn,
    photoRooms,
    visitor,
  } = useRoomState();
  const [done, setDone] = useState("");
  // A stored scene holds memories, which would no longer fit after a turn.
  if (mode !== "points" && mode !== "local") return null;
  // The same goes for a room in this browser.
  const holdsMemories = visitor.memories.some(
    ({ roomId }) => roomId === photoRooms.openId,
  );
  return (
    <section>
      <h3>Where it opens</h3>
      <p className="hint">
        Move to the view you want to start from. This device remembers it for
        this file.
      </p>
      <button
        onClick={() => {
          setStartView();
          setDone("It will open here.");
        }}
        onBlur={() => setDone("")}
      >
        Open on this view
      </button>
      {!holdsMemories && (
        <>
      <h3>If the room is crooked</h3>
      <div className="actions">
        <button
          aria-pressed={leveling}
          onClick={() => {
            setDone("");
            beginLeveling();
            // On a phone the panel covers the floor that has to be tapped.
            if (matchMedia("(max-width: 800px)").matches) openPanel(null);
          }}
        >
          Level the floor
        </button>
        <button
          onClick={() => {
            turnOver();
            setDone("Turned upside down.");
          }}
        >
          Turn upside down
        </button>
        {canUndoTurn && (
          <button
            className="quiet"
            onClick={() => {
              undoTurn();
              setDone("Turned back.");
            }}
          >
            Undo
          </button>
        )}
      </div>
        </>
      )}
      <p role="status" className="hint">
        {done}
      </p>
    </section>
  );
}
