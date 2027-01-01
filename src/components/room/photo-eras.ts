"use client";
import { photoErasOf } from "../timeline/eras";
import { LOUNGE } from "../visitor/store";
import { useRoomState } from "./room-context";

/**
 * The stops on the line of years for rooms made from photos, as Years takes
 * them. The lounge is one while it is open or holds memories of this visitor.
 */
export function usePhotoEras({ keepLounge = false } = {}) {
  const { closeFile, file, photoRooms, select } = useRoomState();
  const { rooms, openId, opening, open } = photoRooms;
  return {
    eras: photoErasOf(rooms, keepLounge || !file),
    openEra: opening || openId || (file ? "" : LOUNGE),
    onEra(id: string) {
      select("");
      if (id === LOUNGE) closeFile();
      else void open(id);
    },
  };
}
