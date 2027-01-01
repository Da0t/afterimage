"use client";
import type { ReactNode } from "react";
import { useRoomState } from "../room/room-context";
import { EXAMPLE } from "../room/generated-room";
import TiltToLook from "../room/tilt-to-look";
import PhotoCaption from "./photo-caption";

/** The caption while someone looks at a scene file of their own. */
export default function FileCaption({
  canKeep,
  canKeepPhotos,
  children,
}: {
  canKeep?: boolean;
  /** Also true for someone without a room, who gets one with their first year. */
  canKeepPhotos?: boolean;
  /** Actions for someone who is signed out, in a room made from a photo. */
  children?: ReactNode;
}) {
  const { status, choice, closeFile, openPanel, photoRooms, lean, reset } =
    useRoomState();
  const made = photoRooms.rooms.find(({ id }) => id === photoRooms.openId);
  if (made)
    return (
      <PhotoCaption made={made} canKeep={canKeepPhotos}>
        {children}
      </PhotoCaption>
    );
  if (
    typeof location !== "undefined" &&
    new URL(location.href).searchParams.get("example") === EXAMPLE
  )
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
          <TiltToLook lean={lean} reset={reset} />
          {/* A full load, so the room opens or leaves the example scene from scratch. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="button" href="/">
            Back to the lounge
          </a>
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
