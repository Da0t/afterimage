"use client";
import "./memories.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { useRoom, useRoomState } from "../room/room-context";
import ExampleMemories from "./example-memories";
import FileCaption from "./file-caption";
import MemoryFields, { emptyDraft } from "./memory-fields";
import MemoryIndex from "./memory-index";
import { byYear, matching } from "./order";
import SavedMemory, { type Correction } from "./saved-memory";
import SearchSettings from "./search-settings";
import { useMeaningSearch, type RoomIds } from "./use-meaning-search";

/** Memories under the picture, for visitors, new members and members. */
export default function Memories() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuth();
  const { account } = useRoomState();
  const room = useRoom();
  return (
    <>
      {account &&
        !isLoading &&
        createPortal(
          isAuthenticated ? (
            <button className="quiet" onClick={() => void signOut()}>
              Sign out
            </button>
          ) : (
            <a className="button quiet" href="/sign-in">
              Sign in
            </a>
          ),
          account,
        )}
      {isLoading ? (
        <Waiting>Connecting…</Waiting>
      ) : !isAuthenticated ? (
        <ExampleMemories canSignIn />
      ) : room === undefined ? (
        <Waiting>Opening your room…</Waiting>
      ) : (
        <RoomMemories key={room?.workspaceId} room={room} />
      )}
    </>
  );
}

function Waiting({ children }: { children: string }) {
  return (
    <section className="memories" aria-label="Room memories">
      <p role="status" className="caption hint">
        {children}
      </p>
    </section>
  );
}

const none: Doc<"memories">[] = [];

function RoomMemories({ room }: { room: RoomIds | null }) {
  const { user } = useAuth();
  const {
    mode,
    setMarkers,
    selectedId,
    select,
    focus,
    reset,
    capture,
    setDraft,
  } = useRoomState();
  const inFile = mode !== "study";
  const notes = useQuery(api.memories.list, room ?? "skip");
  const start = useMutation(api.memories.start);
  const save = useMutation(api.memories.save);
  const search = useMeaningSearch(room, notes);

  const add = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<"read" | "write" | "settings">("read");
  // Both drafts live here, so looking at another memory does not lose them.
  const [draft, changeDraft] = useState(emptyDraft);
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const ordered = useMemo(() => byYear(notes ?? none), [notes]);
  const { found } = search;
  const foundIds = found?.map((note) => note._id).join();
  const shown = useMemo(
    () =>
      foundIds === undefined
        ? matching(ordered, filter)
        : foundIds
            .split(",")
            .flatMap((id) => ordered.find((note) => note._id === id) ?? []),
    [ordered, filter, foundIds],
  );
  // The picture and the list always show the same memories.
  useEffect(() => {
    setMarkers(inFile ? [] : shown.map((note) => ({ ...note, id: note._id })));
    return () => setMarkers([]);
  }, [shown, inFile, setMarkers]);

  const writing = view === "write" && !inFile;
  useEffect(() => {
    setDraft(writing ? draft.text : null);
    return () => setDraft(null);
  }, [writing, draft.text, setDraft]);
  // Picking a memory in the room or the list always shows it.
  const [lastSelected, setLastSelected] = useState(selectedId);
  if (selectedId !== lastSelected) {
    setLastSelected(selectedId);
    if (selectedId) setView("read");
  }

  function leave() {
    select("");
    reset();
  }
  function stopWriting() {
    setProblem("");
    setView("read");
    // The button is enabled again after the next paint.
    requestAnimationFrame(() => add.current?.focus());
  }
  function visit(note: Doc<"memories">) {
    setView("read");
    select(note._id);
    focus(note);
  }

  if (inFile) return <FileCaption />;

  if (!room)
    return (
      <section className="memories" aria-label="Room memories">
        <div className="caption">
          <div className="opening">
            <h1>Start your room, then write down what happened in it.</h1>
            <p>
              This model living room stands in for yours. It is private, and
              nobody else can open it.
            </p>
            <div className="actions">
              <button
                className="primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setProblem("");
                  try {
                    await start();
                  } catch {
                    setProblem("Could not create your room. Try again.");
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? "Creating…" : "Create my room"}
              </button>
            </div>
            {problem && (
              <p role="alert" className="problem">
                {problem}
              </p>
            )}
          </div>
        </div>
      </section>
    );

  const at = shown.findIndex((note) => note._id === selectedId);
  const selected = notes?.find((note) => note._id === selectedId);
  const byMeaning = !!search.state?.enabled;
  const addButton = (
    <button
      ref={add}
      className="primary"
      disabled={writing}
      onClick={() => {
        select("");
        setProblem("");
        setView("write");
      }}
    >
      Add a memory
    </button>
  );
  const listNote =
    (view !== "settings" && search.message) ||
    (found?.length
      ? "Closest in meaning"
      : !shown.length
        ? byMeaning
          ? "No exact match. Press Ask to search by meaning."
          : "Nothing matches. Try another word or year."
        : notes && notes.length >= 100 && "Showing the 100 most recent.");
  return (
    <section className="memories" aria-label="Room memories">
      <div className="caption">
        {writing ? (
          <MemoryFields
            title="What happened here?"
            draft={draft}
            onDraft={changeDraft}
            busy={busy}
            submit="Save here"
            hint="Click anywhere in the room to move it."
            problem={problem}
            onCancel={stopWriting}
            onSubmit={async () => {
              const spot = capture();
              if (!spot) return;
              setBusy(true);
              setProblem("");
              try {
                const id = await save({
                  ...room,
                  ...spot,
                  text: draft.text,
                  memoryDate: draft.date.trim() || "Unknown",
                });
                changeDraft({ ...draft, text: "" });
                setFilter("");
                search.clear();
                stopWriting();
                select(id);
              } catch {
                setProblem(
                  "Could not save. Your words are still here. Check your connection and try again.",
                );
              } finally {
                setBusy(false);
              }
            }}
          />
        ) : view === "settings" ? (
          <SearchSettings search={search} onClose={() => setView("read")} />
        ) : selected ? (
          <SavedMemory
            key={selected._id}
            note={selected}
            own={selected.author === user?.id}
            correction={correction?.id === selected._id ? correction : null}
            onCorrection={setCorrection}
            onNext={
              shown.length > 1
                ? () => visit(shown[(at + 1) % shown.length])
                : undefined
            }
            onLeave={leave}
          />
        ) : !notes ? (
          <p role="status" className="hint">
            Loading memories…
          </p>
        ) : (
          <div className="opening">
            <h1>
              {notes.length
                ? "Pick a memory to walk to the spot where it happened."
                : "Nothing is written here yet. What happened in this room?"}
            </h1>
            <p>
              {notes.length
                ? "Two people can remember the same corner differently, and both stay."
                : "Write the first memory, then click the spot where it belongs."}
            </p>
            <div className="actions">
              {!notes.length && addButton}
              {notes.length > 0 && (
                <button onClick={() => setView("settings")}>
                  Search by meaning is {byMeaning ? "on" : "off"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      {!!notes?.length && (
        <MemoryIndex
          heading={
            <>
              <form
                className="find"
                role="search"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (byMeaning && filter.trim())
                    void search.run(filter.trim());
                }}
              >
                <input
                  type="search"
                  aria-label="Find a memory"
                  maxLength={500}
                  value={filter}
                  onChange={(e) => {
                    setFilter(e.target.value);
                    search.clear();
                  }}
                  placeholder={
                    byMeaning ? "Find a word, or ask" : "Find a word or a year"
                  }
                />
                {byMeaning && !!filter.trim() && (
                  <button disabled={search.busy}>
                    {search.busy ? "Asking…" : "Ask"}
                  </button>
                )}
              </form>
              {addButton}
            </>
          }
          entries={shown.map((note) => ({ ...note, id: note._id }))}
          selectedId={selectedId}
          onPick={(id) => visit(shown.find((note) => note._id === id)!)}
        >
          {listNote && (
            <p role="status" className="hint">
              {listNote}
            </p>
          )}
        </MemoryIndex>
      )}
    </section>
  );
}
