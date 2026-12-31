"use client";
import { useCallback, useEffect, useRef } from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import { useRoomState } from "../room/room-context";
import type { RoomIds } from "./use-meaning-search";

export type Place = Pick<
  Doc<"memories">,
  "_id" | "versionId" | "camera" | "target"
>;

/**
 * Opens a memory and moves the view to its spot. When it belongs to another
 * scene, that scene opens first, because its spot means nothing in this one.
 */
export function useVisit(room: RoomIds | null) {
  const { shown, choice, choose, selectedId, select, focus } = useRoomState();
  /** The memory whose scene is still opening. */
  const waiting = useRef<Place | null>(null);
  /** For answers that arrive after the scene on screen has changed. */
  const onScreen = useRef(shown);

  useEffect(() => {
    onScreen.current = shown;
    const place = waiting.current;
    if (!place) return;
    const left =
      place._id !== selectedId || place.versionId !== choice.versionId;
    if (left || shown === place.versionId) waiting.current = null;
    if (!left && shown === place.versionId) focus(place);
  }, [shown, choice.versionId, selectedId, focus]);

  const workspaceId = room?.workspaceId;
  return useCallback(
    (place: Place) => {
      if (!workspaceId) return;
      const here = onScreen.current === place.versionId;
      waiting.current = here ? null : place;
      if (!here) choose({ workspaceId, versionId: place.versionId });
      select(place._id);
      if (here) focus(place);
    },
    [workspaceId, choose, select, focus],
  );
}
