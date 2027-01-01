"use client";
import { useState } from "react";
import { useConvex } from "convex/react";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { useRoom, useRoomState } from "../room/room-context";
import { carryOver } from "../visitor/carry-over";
import { sendFile } from "./files";
import { reasonFor } from "./keep-scene";

/** Puts every room made from photos into the open private room, with its photo. */
export default function KeepPhotoRooms() {
  const { choose, closeFile, photoRooms, visitor } = useRoomState();
  const { rooms, openId, keeping, setKeeping, remove } = photoRooms;
  const room = useRoom();
  const client = useConvex();
  const { getAccessToken } = useAccessToken();
  const [problem, setProblem] = useState("");

  async function keep() {
    setProblem("");
    setKeeping("Saving…");
    try {
      const { workspaceId, versions, problems } = await carryOver({
        workspaceId: room?.workspaceId ?? null,
        rooms,
        // Written in these rooms before signing in.
        memories: visitor.memories.filter(({ roomId }) =>
          rooms.some(({ id }) => id === roomId),
        ),
        onMemory: (id) => void visitor.dropMemory(id),
        client,
        send: (workspaceId, kind, file, onProgress) =>
          sendFile(workspaceId, kind, file, getAccessToken, onProgress),
        onProgress: setKeeping,
      });
      // Trying again continues where it stopped, so the list stays until then.
      if (problems.length) return setProblem(problems.join(" "));
      choose({ workspaceId, versionId: versions.get(openId) });
      for (const id of versions.keys()) remove(id);
      closeFile();
    } catch (error) {
      setProblem(reasonFor(error, "Could not save. Try again."));
    } finally {
      setKeeping("");
    }
  }
  return (
    <>
      <button
        className="primary"
        disabled={!!keeping}
        onClick={() => void keep()}
      >
        {keeping ||
          (rooms.length > 1
            ? `Keep all ${rooms.length} years`
            : "Keep it in the room")}
      </button>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </>
  );
}
