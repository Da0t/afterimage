"use client";
import "./scenes.css";
import { useRoom, useRoomState, useVersions } from "../room/room-context";
import { inOrder } from "../timeline/eras";
import KeepScene from "./keep-scene";
import KeptScene from "./kept-scene";

/** Keeping the scene file that is open now. */
export function KeepOpenScene() {
  const { file, photoRooms } = useRoomState();
  const room = useRoom();
  const versions = useVersions();
  // Rooms made from photos are kept together, from their caption.
  if (!room || !file || photoRooms.openId || !versions?.[0]?.canAdd)
    return null;
  return (
    // A new file starts a new form.
    <KeepScene
      key={`${file.name} ${file.size} ${file.lastModified}`}
      workspaceId={room.workspaceId}
      file={file}
    />
  );
}

/** Scenes stored with the room. */
export default function Scenes() {
  const { file, choose, select, closeFile } = useRoomState();
  const room = useRoom();
  const versions = useVersions();
  if (!room || !versions?.some((version) => version.scene)) return null;
  const { workspaceId } = room;
  return (
    <section>
      <h3>Kept in this room</h3>
      <ul className="kept-scenes">
        {inOrder(versions).map((version) => (
          <KeptScene
            key={version._id}
            workspaceId={workspaceId}
            version={version}
            open={!file && version._id === room.versionId}
            onOpen={() => {
              select("");
              choose({ workspaceId, versionId: version._id });
              closeFile();
            }}
            removable={versions.length > 1}
          />
        ))}
      </ul>
    </section>
  );
}
