"use client";
import { stageText } from "@/lib/photo-room";
import { useRoomState } from "./room-context";

/**
 * Says what is happening between choosing a photo and seeing its room, over the
 * picture that is still on screen, so nobody takes it for their own room.
 */
export default function MakingRoom() {
  const { photoRooms, panel, arriving, file } = useRoomState();
  const { building } = photoRooms;
  // The open panel already shows each step, and the room's caption the last one.
  if (panel === "scenes" || !arriving || file) return null;
  return (
    <div className="making-room" role="status" data-covers>
      <progress aria-label="Making your room" />
      <p>
        {building
          ? building.of > 1
            ? `Room ${building.number} of ${building.of}. ${stageText[building.stage]}`
            : stageText[building.stage]
          : "Opening your room…"}
      </p>
    </div>
  );
}
