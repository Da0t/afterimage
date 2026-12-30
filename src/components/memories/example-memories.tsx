"use client";
import "./memories.css";
import { useEffect, useMemo, useState } from "react";
import { useRoomState } from "../room/room-context";
import SidePanel from "../room/side-panel";
import { examples } from "./examples";
import FileCaption from "./file-caption";
import MemoryIndex from "./memory-index";
import { matching } from "./order";
import Reading from "./reading";
import Years from "./years";

/** What a visitor sees before signing in: a room that already has memories. */
export default function ExampleMemories({
  canSignIn,
}: {
  canSignIn?: boolean;
}) {
  const { file, setMarkers, selectedId, select, focus, reset } = useRoomState();
  const inFile = !!file;
  const [filter, setFilter] = useState("");
  const shown = useMemo(() => matching(examples, filter), [filter]);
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
  if (inFile) return <FileCaption />;
  return (
    <>
      <section className="words" data-covers aria-label="Room memories">
        {!reading ? (
          <div className="opening">
            <h1>
              Leave a memory on the exact spot in the room where it happened.
            </h1>
            <p>
              Pick a sentence in this room to go to it. The memories here are
              made up, to show how it works.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => visit(examples[0].id)}>
                Go to the first memory
              </button>
              {canSignIn && (
                <a className="button" href="/sign-in">
                  Start your own room
                </a>
              )}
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
      <Years entries={shown} selectedId={selectedId} onPick={visit} />
      <SidePanel name="find" title="Example memories">
        <input
          type="search"
          aria-label="Find a memory"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Find a word or a year"
        />
        {!shown.length && (
          <p role="status" className="hint">
            Nothing matches. Try another word or year.
          </p>
        )}
        <MemoryIndex entries={shown} selectedId={selectedId} onPick={visit} />
      </SidePanel>
    </>
  );
}
