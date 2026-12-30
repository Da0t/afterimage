"use client";
import { useRoomState } from "./room-context";

/** Moves an unsaved spot along the line of sight, for scans with gaps. */
export default function SpotDepth() {
  const { moveSpot } = useRoomState();
  return (
    <div className="spot-depth" role="group" aria-label="Distance of the spot">
      <button type="button" onClick={() => moveSpot(-1)}>
        Closer
      </button>
      <button type="button" onClick={() => moveSpot(1)}>
        Farther
      </button>
    </div>
  );
}
