"use client";
import "./memories.css";
import { useEffect, useMemo, useState } from "react";
import { useRoomState } from "../room/room-context";
import { usePhotoEras } from "../room/photo-eras";
import SidePanel from "../room/side-panel";
import { typed } from "./answer";
import { examples } from "./examples";
import FileCaption from "./file-caption";
import MemoryIndex from "./memory-index";
import Reading from "./reading";
import Years from "./years";

/** What a visitor sees before signing in: a room that already has memories. */
export default function ExampleMemories({
  canSignIn,
}: {
  canSignIn?: boolean;
}) {
  const { file, setMarkers, selectedId, select, focus, reset, openPanel } =
    useRoomState();
  const inFile = !!file;
  const photoEras = usePhotoEras();
  const [filter, setFilter] = useState("");
  const {
    notes: shown,
    clear,
    exact,
  } = useMemo(() => typed(examples, filter), [filter]);
  useEffect(() => {
    setMarkers(inFile ? [] : shown);
    return () => setMarkers([]);
  }, [inFile, shown, setMarkers]);
  const reading = examples.find((note) => note.id === selectedId);
  const visit = (id: string) => {
    const note = examples.find((example) => example.id === id)!;
    select(id);
    focus(note);
  };
  const other = examples.find((note) => note.id === reading?.toldBy);
  // Both sides of the argument are on screen, so neither comes next.
  const next = examples
    .slice(reading ? examples.indexOf(reading) + 1 : 0)
    .find((note) => note !== other);
  const visitFound = (id: string) => {
    visit(id);
    // On a phone the panel covers the room.
    if (matchMedia("(max-width: 800px)").matches) openPanel(null);
  };
  if (inFile)
    return (
      <>
        <FileCaption />
        <Years entries={[]} selectedId="" onPick={() => {}} {...photoEras} />
      </>
    );
  return (
    <>
      <section className="words" data-covers aria-label="Room memories">
        {!reading ? (
          <div className="opening">
            <h1>Step back into a room from one old photo.</h1>
            <p>
              Turn a picture into a room you can look around, then leave
              memories on the exact spot where they happened. The memories in
              this room are made up, to show how it works.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => openPanel("scenes")}>
                Turn a photo into a room
              </button>
              {/* A full load, so the room opens the example scene from scratch. */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a className="button" href="/?example=living-room">
                See an example
              </a>
              <button onClick={() => visit(examples[0].id)}>
                Read the memories
              </button>
            </div>
          </div>
        ) : (
          <Reading
            key={reading.id}
            note={reading}
            byline="Example memory"
            others={
              other && [{ ...other, byline: "Someone else, also an example" }]
            }
            onOther={visit}
          >
            <div className="actions">
              {next ? (
                <button onClick={() => visit(next.id)}>Next memory</button>
              ) : canSignIn ? (
                <a className="button primary" href="/sign-in">
                  Start your own room
                </a>
              ) : null}
              <button
                className="quiet"
                onClick={() => {
                  select("");
                  reset();
                }}
              >
                Back to the whole room
              </button>
            </div>
          </Reading>
        )}
      </section>
      <Years
        entries={shown}
        selectedId={selectedId}
        onPick={visit}
        {...photoEras}
      />
      <SidePanel name="find" title="Example memories">
        <form
          className="find"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (filter.trim() && clear) visitFound(shown[0].id);
          }}
        >
          <input
            type="search"
            aria-label="Find a memory"
            maxLength={500}
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Find a word or a year"
          />
        </form>
        {!exact && (
          <p role="status" className="hint">
            {shown.length
              ? "No exact match. These share words with it."
              : "No memory has these words. Try another word or year."}
          </p>
        )}
        <MemoryIndex
          entries={shown}
          selectedId={selectedId}
          onPick={visitFound}
        />
      </SidePanel>
    </>
  );
}
