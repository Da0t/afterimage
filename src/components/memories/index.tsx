"use client";
import "./memories.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import { useRoom, useRooms, useRoomState, useVersions } from "../room/room-context";
import SidePanel from "../room/side-panel";
import { erasOf } from "../timeline/eras";
import ExampleMemories from "./example-memories";
import FileCaption from "./file-caption";
import MemoryFields, { emptyDraft } from "./memory-fields";
import MemoryIndex from "./memory-index";
import { byYear, matching } from "./order";
import SavedMemory, { type Correction, type Note } from "./saved-memory";
import SearchSettings from "./search-settings";
import { useMeaningSearch, type RoomIds } from "./use-meaning-search";
import Years from "./years";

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
            <a className="button" href="/sign-in">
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
    <section className="words" data-covers aria-label="Room memories">
      <p role="status" className="hint">
        {children}
      </p>
    </section>
  );
}

const none: Note[] = [];

function RoomMemories({ room }: { room: RoomIds | null }) {
  const { user } = useAuth();
  const {
    file,
    shown: shownVersion,
    choose,
    setMarkers,
    selectedId,
    select,
    focus,
    reset,
    capture,
    setDraft,
  } = useRoomState();
  const inFile = !!file;
  const versions = useVersions();
  const versionId = room?.versionId;
  // Until its own scene is on screen, a memory has no spot to stand on.
  const inScene = !inFile && shownVersion === versionId;
  const role = useRooms()?.find(
    ({ workspaceId }) => workspaceId === room?.workspaceId,
  )?.role;
  const canWrite = role === "owner" || role === "editor";
  const notes = useQuery(api.memories.list, room ?? "skip");
  const start = useMutation(api.memories.start);
  const save = useMutation(api.memories.save);
  const search = useMeaningSearch(room, notes);

  const add = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<"read" | "write">("read");
  const [settings, setSettings] = useState(false);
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
    setMarkers(inScene ? shown.map((note) => ({ ...note, id: note._id })) : []);
    return () => setMarkers([]);
  }, [shown, inScene, setMarkers]);

  const writing = view === "write" && inScene && canWrite;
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

  if (inFile)
    return (
      <FileCaption canKeep={versions?.some((version) => version.canAdd)} />
    );

  if (!room)
    return (
      <section className="words" data-covers aria-label="Room memories">
        <div className="opening">
          <h1>Start your room, then write down what happened in it.</h1>
          <p>
            This lounge stands in for your own room. What you write is private.
            Only people you invite can open it.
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
      </section>
    );

  const at = shown.findIndex((note) => note._id === selectedId);
  const selected = notes?.find((note) => note._id === selectedId);
  const entries = shown.map((note) => ({ ...note, id: note._id }));
  const byMeaning = !!search.state?.enabled;
  const addButton = (
    <button
      ref={add}
      className="primary"
      disabled={!inScene}
      aria-label="Add a memory"
      onClick={() => {
        select("");
        setProblem("");
        setView("write");
      }}
    >
      Add <span>&nbsp;a memory</span>
    </button>
  );
  const listNote =
    (!settings && search.message) ||
    (found?.length
      ? "Closest in meaning"
      : !notes?.length
        ? "Nothing is written here yet."
        : !shown.length
          ? byMeaning
            ? "No exact match. Press Ask to search by meaning."
            : "Nothing matches. Try another word or year."
          : notes && notes.length >= 100 && "Showing the 100 most recent.");
  return (
    <>
      <section className="words" data-covers aria-label="Room memories">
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
        ) : selected ? (
          <SavedMemory
            key={selected._id}
            note={selected}
            own={selected.author === user?.id}
            canChange={canWrite && selected.author === user?.id}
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
                ? "Pick a memory to go to the spot where it happened."
                : canWrite
                  ? "Nothing is written here yet. What happened in this room?"
                  : "Nothing is written here yet."}
            </h1>
            <p>
              {notes.length
                ? "Two people can remember the same corner differently, and both stay."
                : canWrite
                  ? "Write the first memory, then click the spot where it belongs."
                  : "You can look around. New memories appear here as people add them."}
            </p>
          </div>
        )}
      </section>
      <Years
        entries={entries}
        selectedId={selectedId}
        onPick={(id) => visit(shown.find((note) => note._id === id)!)}
        eras={erasOf(versions ?? [], room.versionId)}
        openEra={room.versionId}
        onEra={(id) => {
          select("");
          choose({
            workspaceId: room.workspaceId,
            versionId: id as typeof room.versionId,
          });
        }}
      >
        {notes && canWrite && !writing && addButton}
      </Years>
      <SidePanel name="find" title="Memories in this room">
        <form
          className="find"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (byMeaning && filter.trim()) void search.run(filter.trim());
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
        {listNote && notes && (
          <p role="status" className="hint">
            {listNote}
          </p>
        )}
        <MemoryIndex
          entries={entries}
          selectedId={selectedId}
          onPick={(id) => visit(shown.find((note) => note._id === id)!)}
        />
        {settings ? (
          <SearchSettings search={search} onClose={() => setSettings(false)} />
        ) : (
          <button className="quiet" onClick={() => setSettings(true)}>
            Search by meaning is {byMeaning ? "on" : "off"}
          </button>
        )}
      </SidePanel>
    </>
  );
}
