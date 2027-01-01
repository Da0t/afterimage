"use client";
import { useState, type ReactNode } from "react";
import { printNotes, smallPhotos } from "@/lib/photo-room";
import type { PhotoRoom } from "../room/photo-rooms";
import { useRoomState } from "../room/room-context";
import TiltToLook from "../room/tilt-to-look";
import KeepPhotoRooms from "../scenes/keep-photo-rooms";

/** The caption while someone is in a room made from a photo. */
export default function PhotoCaption({
  made,
  canKeep,
  children,
}: {
  made: PhotoRoom;
  canKeep?: boolean;
  /** What someone who is signed out can do with the room. */
  children?: ReactNode;
}) {
  const { choice, closeFile, openPanel, photoRooms, lean, reset } =
    useRoomState();
  const { rooms, keeping, setDate } = photoRooms;
  const date = made.date.trim();
  const cleaned = printNotes.get(made.scene);
  return (
    <section
      className="words opening"
      data-covers
      aria-label="Your photo as a room"
    >
      <h1>{date || "Your photo, as a room."}</h1>
      <p>
        {cleaned && `Looks like an old print: we ${cleaned.join(" and ")}. `}
        {smallPhotos.has(made.scene) &&
          "This photo is small, so the room looks soft. A bigger scan will be sharper. "}
        {rooms.length > 1
          ? "Slide along the years to see the room change."
          : "Drag to look around."}{" "}
        The dark gaps are places the camera never saw.
        {canKeep
          ? " Keep it to leave memories in it and share it with family."
          : " Add a memory on the exact spot where it happened."}
      </p>
      {!date && (
        <AskYear key={made.id} onYear={(date) => setDate(made.id, date)} />
      )}
      <div className="actions">
        {canKeep ? (
          <KeepPhotoRooms />
        ) : (
          (children ?? (
            <a className="button primary" href="/sign-in">
              Sign in to keep it
            </a>
          ))
        )}
        <TiltToLook lean={lean} reset={reset} />
        <button onClick={() => openPanel("scenes")}>Add another year</button>
        <button disabled={!!keeping} onClick={closeFile}>
          {choice.versionId ? "Back to the room" : "Back to the lounge"}
        </button>
      </div>
    </section>
  );
}

function AskYear({ onYear }: { onYear: (date: string) => void }) {
  const [date, setDate] = useState("");
  return (
    <form
      className="ask-year"
      onSubmit={(e) => {
        e.preventDefault();
        onYear(date.trim());
      }}
    >
      <input
        aria-label="When did the room look like this?"
        maxLength={100}
        value={date}
        placeholder="What year was this?"
        onChange={(e) => setDate(e.target.value)}
      />
      <button disabled={!date.trim()}>Save the year</button>
    </form>
  );
}
