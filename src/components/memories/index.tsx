"use client";
import "./memories.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAccessToken, useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import {
  useRoom,
  useRooms,
  useRoomState,
  useVersions,
} from "../room/room-context";
import SaveAfterSignIn from "../visitor/save-after-sign-in";
import { reasonFor } from "../scenes/keep-scene";
import { usePhotoEras } from "../room/photo-eras";
import Integrations from "../room/integrations";
import PanelBoundary from "../room/panel-boundary";
import SidePanel from "../room/side-panel";
import { erasOf } from "../timeline/eras";
import AboutMemory from "./about-memory";
import ExampleMemories from "./example-memories";
import FileCaption from "./file-caption";
import MemoryFields, { emptyDraft, pointWord } from "./memory-fields";
import RecordMemory from "./record-memory";
import MemoryIndex from "./memory-index";
import { nextMoment, onePerMoment, otherAccounts } from "./moments";
import { count } from "./people";
import { sendPhotos } from "./photos";
import SavedMemory, { type Edit, type Note } from "./saved-memory";
import SearchSettings from "./search-settings";
import { useFind } from "./use-find";
import type { RoomIds } from "./use-meaning-search";
import { useVisit, type Place } from "./use-visit";
import WhatChanged from "./what-changed";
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
      ) : (
        <SaveAfterSignIn isNew={room === undefined ? undefined : !room}>
          {room === undefined ? (
            <Waiting>Opening your room…</Waiting>
          ) : (
            <RoomMemories key={room?.workspaceId} room={room} />
          )}
        </SaveAfterSignIn>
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
  const { getAccessToken } = useAccessToken();
  const {
    file,
    shown: shownVersion,
    choose,
    setMarkers,
    selectedId,
    select,
    reset,
    capture,
    setDraft,
    panel,
    openPanel,
  } = useRoomState();
  const inFile = !!file;
  const photoEras = usePhotoEras();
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
  const goTo = useVisit(room);
  const find = useFind(room, notes, visitFound);
  const waiting = useQuery(
    api.corrections.waiting,
    room ? { workspaceId: room.workspaceId } : "skip",
  );

  const add = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<"read" | "write">("read");
  const [settings, setSettings] = useState(false);
  // Both drafts live here, so looking at another memory does not lose them.
  const [draft, changeDraft] = useState(emptyDraft);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const foundIds = find.list.map(({ id }) => id).join();
  /** Of what is found, the memories that stand in the open scene. */
  const shown = useMemo(
    () =>
      foundIds
        .split(",")
        .flatMap((id) => (notes ?? none).find((note) => note._id === id) ?? []),
    [notes, foundIds],
  );
  // The picture shows the same memories as the list, as far as they are in it.
  useEffect(() => {
    setMarkers(
      inScene
        ? onePerMoment(shown, selectedId).map((note) => ({
            ...note,
            id: note._id,
          }))
        : [],
    );
    return () => setMarkers([]);
  }, [shown, selectedId, inScene, setMarkers]);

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
    if (panel === "memory") openPanel(null);
  }
  function stopWriting() {
    setProblem("");
    setView("read");
    // The button is enabled again after the next paint.
    requestAnimationFrame(() => add.current?.focus());
  }
  function visit(note: Place) {
    setView("read");
    goTo(note);
  }
  function visitFound(note: Place) {
    visit(note);
    // On a phone the panel covers the room.
    if (matchMedia("(max-width: 800px)").matches) openPanel(null);
  }

  if (inFile) {
    const canKeep = versions?.some((version) => version.canAdd);
    return (
      <>
        <FileCaption canKeep={canKeep} canKeepPhotos={!room || canKeep} />
        <Years entries={[]} selectedId="" onPick={() => {}} {...photoEras} />
      </>
    );
  }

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

  const selected = notes?.find((note) => note._id === selectedId);
  const next = selected && nextMoment(selected, shown);
  function startEditing(started: Edit | null) {
    setEdit(started);
    // On a phone the panel would cover the words.
    if (started) openPanel(null);
  }
  const entries = shown.map((note) => ({ ...note, id: note._id }));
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
    find.note ||
    (!find.question &&
      (!notes?.length
        ? "Nothing is written here yet."
        : notes.length >= 100 && "Showing the 100 most recent."));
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
            hint={`${pointWord()} anywhere in the room to move it.`}
            problem={problem}
            spot
            photoProblem={setProblem}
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
                  memoryDate: draft.date,
                  photoAssetIds: await sendPhotos(
                    room.workspaceId,
                    draft.photos,
                    getAccessToken,
                  ),
                });
                changeDraft({ ...draft, text: "", photos: [] });
                find.type("");
                stopWriting();
                select(id);
              } catch (error) {
                setProblem(
                  reasonFor(
                    error,
                    "Could not save. Your words are still here. Check your connection and try again.",
                  ),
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
            others={otherAccounts(selected, notes!)}
            userId={user?.id}
            edit={edit?.id === selected._id ? edit : null}
            onEdit={startEditing}
            onOpen={select}
            onNext={next && (() => visit(next))}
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
            <div className="actions">
              {waiting && waiting.length > 0 && (
                <button
                  onClick={() => {
                    visit(waiting[0].memory);
                    openPanel("memory");
                  }}
                >
                  Answer {count(waiting.length, "suggested correction")}
                </button>
              )}
              {notes.length > 0 && (
                <button
                  className="quiet"
                  aria-expanded={panel === "changes"}
                  aria-controls="changes"
                  onClick={() =>
                    openPanel(panel === "changes" ? null : "changes")
                  }
                >
                  What changed
                </button>
              )}
            </div>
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
        {notes && canWrite && !writing && (
          <>
            <RecordMemory room={room} disabled={!inScene} />
            {addButton}
          </>
        )}
      </Years>
      <SidePanel name="memory" title="About this memory">
        {/* Photos are fetched when they are drawn, so not before it opens. */}
        {panel === "memory" &&
          (selected ? (
            <AboutMemory
              key={selected._id}
              note={selected}
              onEdit={startEditing}
              onDeleted={leave}
            />
          ) : (
            <p className="hint">Pick a memory to see where it comes from.</p>
          ))}
      </SidePanel>
      <SidePanel name="changes" title="What changed">
        {panel === "changes" && (
          <WhatChanged
            workspaceId={room.workspaceId}
            onVisit={(place) => visit(place)}
          />
        )}
      </SidePanel>
      <SidePanel name="find" title="Memories in this room">
        <form
          className="find"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void find.submit();
          }}
        >
          <input
            type="search"
            aria-label="Find a memory"
            maxLength={500}
            value={find.filter}
            onChange={(e) => find.type(e.target.value)}
            placeholder={
              find.canAsk ? "Find a word, or ask" : "Find a word or a year"
            }
          />
          {find.canAsk && !!find.question && (
            <button disabled={find.meaning.asking}>
              {find.meaning.asking ? "Asking…" : "Ask"}
            </button>
          )}
        </form>
        {listNote && notes && (
          <p role="status" className="hint">
            {listNote}
          </p>
        )}
        <MemoryIndex
          entries={find.list}
          selectedId={selectedId}
          onPick={(id) => visitFound(find.list.find((note) => note.id === id)!)}
        />
        {settings ? (
          <SearchSettings
            search={find.meaning}
            onClose={() => setSettings(false)}
          />
        ) : (
          <button className="quiet" onClick={() => setSettings(true)}>
            Search by meaning is {find.canAsk ? "on" : "off"}
          </button>
        )}
        <PanelBoundary title="Recordings">
          <Integrations />
        </PanelBoundary>
      </SidePanel>
    </>
  );
}
