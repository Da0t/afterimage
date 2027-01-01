"use client";
import { useRoomState } from "../room/room-context";
import { EXAMPLE } from "../room/generated-room";
import { photoEras } from "../timeline/eras";
import Years from "./years";

/** The caption while someone looks at a scene file of their own. */
export default function FileCaption({ canKeep }: { canKeep?: boolean }) {
  const { status, choice, closeFile, openPanel, photoRooms } = useRoomState();
  const made = photoRooms.rooms.find(({ id }) => id === photoRooms.openId);
  const eras = photoEras(photoRooms.rooms);
  if (made)
    return (
      <>
      <section className="words opening" data-covers aria-label="Your photo as a room">
        <h1>{made.date.trim() || "Your photo, as a room."}</h1>
        <p>
          {eras.length
            ? "Slide along the years to see the room change."
            : "Drag to look around."}{" "}
          The dark gaps are places the camera never saw.
          {canKeep
            ? " Keep it to leave memories in it and share it with family."
            : " Sign in to keep it and leave memories in it."}
        </p>
        <div className="actions">
          {canKeep ? (
            <button className="primary" onClick={() => openPanel("scenes")}>
              Keep it in the room
            </button>
          ) : (
            <a className="button primary" href="/sign-in">Sign in to keep it</a>
          )}
          <button onClick={() => openPanel("scenes")}>Add another year</button>
          <button onClick={closeFile}>
            {choice.versionId ? "Back to the room" : "Back to the lounge"}
          </button>
        </div>
      </section>
      <Years
        entries={[]}
        selectedId=""
        onPick={() => {}}
        eras={eras}
        openEra={photoRooms.opening || photoRooms.openId}
        onEra={(id) => void photoRooms.open(id)}
      />
      </>
    );
  if (typeof location !== "undefined" && new URL(location.href).searchParams.get("example") === EXAMPLE)
    return (
      <section className="words opening" data-covers aria-label="Example room">
        <h1>A room Afterimage built from one photo.</h1>
        <p>
          Made in seconds on a laptop from a single picture of a real living
          room, with no paid service. Drag to look around: the dark gaps are
          places the camera never saw. Photo: Mip-NeRF 360 “room”, Barron et
          al., CVPR 2022, CC BY 4.0.
        </p>
        <div className="actions">
          {/* A full load, so the room opens or leaves the example scene from scratch. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="button" href="/">Back to the lounge</a>
        </div>
      </section>
    );
  return (
    <section className="words opening" data-covers aria-label="Your scene">
      <h1>{status}</h1>
      <p>
        {canKeep
          ? "Only you can see it. Keep it in the room to write memories in it."
          : "Memories can only be written in a scene that is kept in a room."}
      </p>
      <div className="actions">
        {canKeep && (
          <button className="primary" onClick={() => openPanel("scenes")}>
            Keep it in the room
          </button>
        )}
        <button onClick={closeFile}>
          {choice.versionId ? "Back to the room" : "Back to the lounge"}
        </button>
      </div>
    </section>
  );
}
