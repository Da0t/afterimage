"use client";
import "./memories.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SceneMarker } from "@/scene/types";
import { usePhotoEras } from "../room/photo-eras";
import { useRoomState } from "../room/room-context";
import SidePanel from "../room/side-panel";
import SignInToSave from "../visitor/sign-in-to-save";
import { LOUNGE, type BrowserMemory } from "../visitor/store";
import { amount } from "../visitor/words";
import { typed } from "./answer";
import { examples } from "./examples";
import FileCaption from "./file-caption";
import MemoryFields, {
  emptyDraft,
  pointWord,
  type Draft,
} from "./memory-fields";
import MemoryIndex from "./memory-index";
import { byYear } from "./order";
import Reading from "./reading";
import Years from "./years";

type Entry = SceneMarker & { toldBy?: string };
const none: Entry[] = [];

/**
 * What a visitor sees before signing in: a room with example memories, and the
 * rooms they make from photos. They can write in all of them. What they write
 * stays in this browser until they sign in.
 */
export default function ExampleMemories({
  canSignIn,
}: {
  canSignIn?: boolean;
}) {
  const {
    file,
    room,
    photoRooms,
    visitor,
    setMarkers,
    selectedId,
    select,
    focus,
    reset,
    capture,
    setDraft,
    openPanel,
  } = useRoomState();
  const { memories, keeps, putMemory, dropMemory } = visitor;
  const photoEras = usePhotoEras({
    keepLounge: memories.some(({ roomId }) => roomId === LOUNGE),
  });
  const { openId } = photoRooms;
  // A file someone is only looking at is no place to write.
  const place = openId || (file ? "" : LOUNGE);
  const inLounge = place === LOUNGE;

  const notes = useMemo(() => {
    const mine = memories.filter(({ roomId }) => roomId === place);
    return byYear<Entry>(inLounge ? [...examples, ...mine] : mine);
  }, [memories, place, inLounge]);
  const [filter, setFilter] = useState("");
  const {
    notes: shown,
    clear,
    exact,
  } = useMemo(
    () =>
      notes.length
        ? typed(notes, filter)
        : { notes: none, clear: false, exact: true },
    [notes, filter],
  );
  useEffect(() => {
    setMarkers(shown);
    return () => setMarkers([]);
  }, [shown, setMarkers]);

  const add = useRef<HTMLButtonElement>(null);
  /** Where someone is writing. Going to another room only sets the words aside. */
  const [writingIn, setWritingIn] = useState("");
  const [draft, changeDraft] = useState<Draft>(emptyDraft);
  /** The memory that is being changed, if it is not a new one. */
  const [changing, setChanging] = useState<BrowserMemory | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [deleting, setDeleting] = useState("");
  const reading = notes.find((note) => note.id === selectedId);
  const writing = !!place && writingIn === place && !reading;
  // A changed memory keeps its spot, so there is none to choose.
  const placing = writing && !changing;
  useEffect(() => {
    setDraft(placing ? draft.text : null);
    return () => setDraft(null);
  }, [placing, draft.text, setDraft]);

  const visit = (id: string) => {
    const note = notes.find((note) => note.id === id)!;
    select(id);
    focus(note);
  };
  const visitFound = (id: string) => {
    visit(id);
    // On a phone the panel covers the room.
    if (matchMedia("(max-width: 800px)").matches) openPanel(null);
  };
  const leave = () => {
    select("");
    reset();
  };
  function stopWriting() {
    setProblem("");
    setWritingIn("");
    if (changing) {
      setChanging(null);
      changeDraft(emptyDraft);
    }
    // The button is there again after the next paint.
    requestAnimationFrame(() => add.current?.focus());
  }
  async function save() {
    const spot = changing ?? capture();
    if (!spot) return;
    const memory: BrowserMemory = {
      id: changing?.id ?? crypto.randomUUID(),
      roomId: changing?.roomId ?? place,
      writtenAt: changing?.writtenAt ?? Date.now(),
      position: [...spot.position],
      camera: [...spot.camera],
      target: [...spot.target],
      text: draft.text.trim(),
      // The words the backend uses when there is no date.
      memoryDate: draft.date.trim() || "Unknown",
      photos: draft.photos,
    };
    setBusy(true);
    await putMemory(memory);
    setBusy(false);
    setFilter("");
    stopWriting();
    changeDraft({ ...emptyDraft, date: changing ? "" : draft.date });
    select(memory.id);
  }

  if (!place) return <FileCaption />;

  const mine = memories.find(({ id }) => id === reading?.id);
  const other = notes.find((note) => note.id === reading?.toldBy);
  // Both sides of the argument are on screen, so neither comes next.
  const next = notes
    .slice(reading ? notes.indexOf(reading) + 1 : 0)
    .find((note) => note !== other);
  const made = amount(photoRooms.rooms.length, memories.length);
  const where = keeps
    ? "only in this browser"
    : "only on this page, because this browser does not let it be kept";
  const signIn = !!canSignIn && !!made;
  // A new room asks for its first memory before it asks for an account.
  const addFirst = !!made && (!signIn || (!!openId && !notes.length));

  return (
    <>
      {writing ? (
        <section className="words" data-covers aria-label="Room memories">
          <MemoryFields
            title={changing ? "Change this memory" : "What happened here?"}
            draft={draft}
            onDraft={changeDraft}
            photoProblem={setProblem}
            busy={busy}
            submit={changing ? "Save" : "Save here"}
            hint={
              changing
                ? "It stays on its spot."
                : `${pointWord()} anywhere in the room to move it. It is kept ${where}.`
            }
            problem={problem}
            spot={!changing}
            onCancel={stopWriting}
            onSubmit={() => void save()}
          />
        </section>
      ) : reading ? (
        <section className="words" data-covers aria-label="Room memories">
          <Reading
            key={reading.id}
            note={reading}
            byline={mine ? `Written by you, ${where}` : "Example memory"}
            others={
              other && [{ ...other, byline: "Someone else, also an example" }]
            }
            onOther={visit}
          >
            {mine && deleting === mine.id ? (
              <div className="confirm">
                <p>Delete this memory? This cannot be undone.</p>
                <div className="actions">
                  <button
                    className="danger"
                    onClick={async () => {
                      await dropMemory(mine.id);
                      leave();
                    }}
                  >
                    Delete permanently
                  </button>
                  <button onClick={() => setDeleting("")}>Keep</button>
                </div>
              </div>
            ) : (
              <div className="actions">
                {mine && canSignIn && <SignInToSave primary />}
                {next ? (
                  <button onClick={() => visit(next.id)}>Next memory</button>
                ) : (
                  !mine &&
                  canSignIn &&
                  !made && (
                    <a className="button primary" href="/sign-in">
                      Start your own room
                    </a>
                  )
                )}
                <button className="quiet" onClick={leave}>
                  Back to the whole room
                </button>
                {mine && (
                  <>
                    <button
                      className="quiet"
                      onClick={() => {
                        const { text, memoryDate, photos } = mine;
                        setChanging(mine);
                        changeDraft({
                          text,
                          date: memoryDate === "Unknown" ? "" : memoryDate,
                          photos,
                        });
                        setWritingIn(place);
                        select("");
                      }}
                    >
                      Change
                    </button>
                    <button
                      className="quiet"
                      onClick={() => setDeleting(mine.id)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </Reading>
        </section>
      ) : openId ? (
        <FileCaption>
          {signIn && <SignInToSave primary={!addFirst} />}
        </FileCaption>
      ) : (
        <section className="words" data-covers aria-label="Room memories">
          <div className="opening">
            <h1>Step back into a room from one old photo.</h1>
            <p>
              {made ? (
                <>
                  You made {made}, kept {where}.
                  {canSignIn &&
                    " Sign in to save them to a private room and share it with family."}
                </>
              ) : (
                <>
                  Turn a picture into a room you can look around, then leave
                  memories on the exact spot where they happened. The memories
                  in this room are made up. Add one of your own to try it.
                </>
              )}
            </p>
            <div className="actions">
              {signIn && <SignInToSave primary />}
              <button
                className={signIn ? undefined : "primary"}
                onClick={() => openPanel("scenes")}
              >
                Turn a photo into a room
              </button>
              {!made && (
                // A full load, so the room opens the example scene from scratch.
                // eslint-disable-next-line @next/next/no-html-link-for-pages
                <a className="button" href="/?example=living-room">
                  See an example
                </a>
              )}
              <button onClick={() => visit(notes[0].id)}>
                Read the memories
              </button>
            </div>
          </div>
        </section>
      )}
      <Years
        entries={shown}
        selectedId={selectedId}
        onPick={visit}
        {...photoEras}
      >
        {!writing && (
          <button
            ref={add}
            className={addFirst ? "primary" : undefined}
            disabled={inLounge && room !== "ready"}
            aria-label="Add a memory"
            onClick={() => {
              select("");
              setProblem("");
              if (changing) changeDraft(emptyDraft);
              setChanging(null);
              setWritingIn(place);
            }}
          >
            Add <span>&nbsp;a memory</span>
          </button>
        )}
      </Years>
      <SidePanel
        name="find"
        title={inLounge ? "Memories in this room" : "Your memories in this room"}
      >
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
        {(!notes.length || !exact) && (
          <p role="status" className="hint">
            {!notes.length
              ? "Nothing is written here yet."
              : shown.length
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
