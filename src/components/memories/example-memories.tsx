"use client";
import "./memories.css";
import { useEffect } from "react";
import { useRoomState } from "../room/room-context";
import { examples } from "./examples";
import FileCaption from "./file-caption";
import MemoryIndex from "./memory-index";
import Reading from "./reading";

/** What a visitor sees before signing in: a room that already has memories. */
export default function ExampleMemories({
  canSignIn,
}: {
  canSignIn?: boolean;
}) {
  const { mode, setMarkers, selectedId, select, focus, reset } = useRoomState();
  const inFile = mode !== "study";
  useEffect(() => {
    setMarkers(inFile ? [] : examples);
    return () => setMarkers([]);
  }, [inFile, setMarkers]);
  const at = examples.findIndex((note) => note.id === selectedId);
  const visit = (note: (typeof examples)[number]) => {
    select(note.id);
    focus(note);
  };
  if (inFile) return <FileCaption />;
  return (
    <section className="memories" aria-label="Room memories">
      <div className="caption">
        {at < 0 ? (
          <div className="opening">
            <h1>
              Leave a family memory on the exact spot in the room where it
              happened.
            </h1>
            <p>
              Pick any sentence in the picture to walk to it. This room and its
              memories are an example.
            </p>
            <div className="actions">
              <button className="primary" onClick={() => visit(examples[0])}>
                Walk to the first memory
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
            key={examples[at].id}
            note={examples[at]}
            byline="Example memory"
          >
            <div className="actions">
              {at + 1 < examples.length ? (
                <button
                  className="primary"
                  onClick={() => visit(examples[at + 1])}
                >
                  Next memory
                </button>
              ) : canSignIn ? (
                <a className="button primary" href="/sign-in">
                  Start your own room
                </a>
              ) : null}
              <button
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
      </div>
      <MemoryIndex
        heading={<h2>Example memories</h2>}
        entries={examples}
        selectedId={selectedId}
        onPick={(id) => visit(examples.find((note) => note.id === id)!)}
      />
    </section>
  );
}
