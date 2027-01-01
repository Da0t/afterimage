"use client";
import "./scenes.css";
import { useRoom, useRoomState, useVersions } from "../room/room-context";
import { inOrder } from "../timeline/eras";
import KeepScene from "./keep-scene";
import KeptScene from "./kept-scene";

/** Scenes stored with the room, and keeping the file that is open now. */
export default function Scenes() {
  const { file, choose, select, closeFile, photoRooms } = useRoomState();
  const room = useRoom();
  const versions = useVersions();
  if (!room || !versions) return null;
  const { workspaceId } = room;
  const kept = versions.some((version) => version.scene);
  return (
    <>
      {/* Rooms made from photos are kept together, from their caption. */}
      {file && !photoRooms.openId && versions[0]?.canAdd && (
        // A new file starts a new form.
        <KeepScene
          key={`${file.name} ${file.size} ${file.lastModified}`}
          workspaceId={workspaceId}
          file={file}
        />
      )}
      {kept && (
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
      )}
    </>
  );
}
