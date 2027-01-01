"use client";
import type { RefObject } from "react";
import { useRoomState } from "./room-context";
import SceneView from "./scene-view";
import SpotDepth from "./spot-depth";

/** The first few whole words of a memory, enough to recognize it in the room. */
export function opening(text: string, limit = 30) {
  const line = text.trim().replace(/\s+/g, " ");
  if (line.length <= limit) return line;
  const cut = line.lastIndexOf(" ", limit);
  return `${line.slice(0, cut > 8 ? cut : limit).replace(/[.,;:!?]+$/, "")}…`;
}

/**
 * The words standing in the room. The scene moves these elements onto their
 * spots, and the years and the list offer the same choices without it.
 */
export default function Spots({
  overlay,
}: {
  overlay: RefObject<HTMLDivElement | null>;
}) {
  const { markers, selectedId, select, focus, draft, photo } = useRoomState();
  return (
    <>
      <SceneView />
      {/* Spots belong to the 3D view. On a photo they would point at nothing. */}
      <div className="spots" ref={overlay} hidden={!!photo}>
        {markers.map((marker) => (
          <button
            key={marker.id}
            className="spot"
            data-spot={marker.id}
            data-view="off"
            aria-pressed={selectedId === marker.id}
            onClick={() => {
              select(marker.id);
              focus(marker);
            }}
          >
            <span>
              {selectedId === marker.id
                ? marker.memoryDate
                : opening(marker.text)}
            </span>
          </button>
        ))}
        {draft !== null && (
          <div className="spot" data-spot="draft" data-view="off">
            <span aria-hidden>
              {draft.trim() ? opening(draft) : "Your memory goes here"}
            </span>
            <SpotDepth />
          </div>
        )}
      </div>
    </>
  );
}
