"use client";
import "./room.css";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { OpenOptions } from "@/scene/types";
import { useScene } from "@/scene/use-scene";
import Memories from "../memories";
import ExampleMemories from "../memories/example-memories";
import { BackendEnabled } from "../providers";
import Scenes, { KeepOpenScene } from "../scenes";
import Sharing from "../sharing";
import Timeline from "../timeline";
import { BeginVisit, BeginVisitOrStay } from "../visitor/begin";
import { useVisitor } from "../visitor/use-visitor";
import PanelBoundary from "./panel-boundary";
import {
  RoomProvider,
  type OpenPanel,
  type RoomChoice,
  type Shown,
} from "./room-context";
import SceneTools from "./scene-tools";
import GeneratedRoom from "./generated-room";
import MakingRoom from "./making-room";
import { LOADING_SCENE } from "@/scene/types";
import { usePhotoRooms } from "./photo-rooms";
import Spots from "./spots";

const typing = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest("input, textarea, select, [contenteditable]");

/**
 * The room fills the window. Words stand in the dark under it, years run along
 * the bottom edge, and one panel at a time opens on the right. Each feature
 * fills one slot from its own folder: sharing in the header, scenes in the side
 * panel, the timeline and memories along the bottom. Slots read what they need
 * with useRoom and useRoomState.
 */
export default function Room() {
  const backendEnabled = useContext(BackendEnabled);
  // With a backend, the timeline decides which scene opens first.
  const { host, overlay, controls } = useScene({ hold: backendEnabled });
  const [choice, choose] = useState<RoomChoice>({});
  const [panel, openPanel] = useState<OpenPanel>(null);
  const [account, setAccount] = useState<HTMLElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [shown, setShown] = useState<Shown>(null);
  const { mode, room, selectedId, draft, openPicked, showStudy } = controls;
  const openFiles = useCallback(
    async (files: File[], options?: OpenOptions) => {
      const opened = await openPicked(files, options);
      if (opened) setFile(opened);
      return !!opened;
    },
    [openPicked],
  );
  const photoRooms = usePhotoRooms(file, openFiles);
  const loading =
    !!photoRooms.building ||
    !!photoRooms.opening ||
    (!!file && controls.status === LOADING_SCENE);
  // Switching between years of a room blends, and is no arrival.
  const [arriving, setArriving] = useState(false);
  if (!arriving && loading && !file) setArriving(true);
  if (arriving && !loading) setArriving(false);
  const visitor = useVisitor(photoRooms);
  const closeFile = useCallback(() => {
    setFile(null);
    if (!backendEnabled) showStudy();
  }, [backendEnabled, showStudy]);
  const state = useMemo(
    () => ({
      ...controls,
      choice,
      choose,
      file,
      openFiles,
      closeFile,
      photoRooms,
      visitor,
      shown,
      setShown,
      arriving,
      account,
      panel,
      openPanel,
    }),
    [
      controls,
      choice,
      file,
      openFiles,
      closeFile,
      photoRooms,
      visitor,
      shown,
      arriving,
      account,
      panel,
    ],
  );
  const inRoom = !file;
  const inLounge = inRoom && mode === "study";
  const opening = inRoom && shown === "opening";
  // Visitors write in the rooms they made, as members do in theirs.
  const hasMemories = inRoom || (visitor.visiting && !!photoRooms.openId);

  useEffect(() => {
    if (!hasMemories) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || typing(e.target)) return;
      e.preventDefault();
      openPanel("find");
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [hasMemories]);

  /** Phones show only the first word. */
  const toggle = (name: "find" | "scenes", first: string, rest: string) => (
    <button
      className="quiet"
      aria-label={`${first} ${rest}`}
      aria-expanded={panel === name}
      aria-controls={name}
      onClick={() => openPanel(panel === name ? null : name)}
    >
      {first} <span>{rest}</span>
    </button>
  );
  return (
    <RoomProvider value={state}>
      {backendEnabled ? (
        <PanelBoundary title="Your visit" silent>
          <BeginVisitOrStay />
        </PanelBoundary>
      ) : (
        <BeginVisit signedIn={false} />
      )}
      <GeneratedRoom />
      <main
        className="room"
        data-panel={!!panel}
        data-reading={!!selectedId && hasMemories}
        data-writing={draft !== null}
      >
        <div
          className="picture"
          data-arriving={arriving}
          data-room={
            opening
              ? "loading"
              : inRoom && shown === "photo"
                ? "photo"
                : inLounge
                  ? room
                  : "ready"
          }
        >
          <div className="viewport" ref={host} />
          <Spots overlay={overlay} />
        </div>
        <MakingRoom />
        <header>
          <strong data-covers>Afterimage</strong>
          <nav aria-label="Room" data-covers>
            {backendEnabled && (
              <PanelBoundary title="Sharing">
                <Sharing />
              </PanelBoundary>
            )}
            {hasMemories && toggle("find", "Find", "a memory")}
            {toggle("scenes", "Photo", "to room")}
            <div className="account" ref={setAccount} />
          </nav>
        </header>
        {controls.error &&
        panel !== "scenes" &&
        // The timeline explains a stored scene that cannot open.
        !opening &&
        shown !== "photo" ? (
          <p role="alert" className="room-note">
            {controls.error}
          </p>
        ) : (
          inLounge &&
          !opening &&
          room !== "ready" && (
            <p role="status" className="room-note">
              {room === "loading" ? (
                "Loading the room…"
              ) : (
                <>
                  The room could not load. Its memories are still here.
                  <button onClick={controls.retryRoom}>Try again</button>
                </>
              )}
            </p>
          )
        )}
        <div className="view-controls" data-covers>
          {inLounge && !opening && (
            <a
              className="credit"
              href="http://qianyi.info/scenedata.html"
              rel="noreferrer"
              target="_blank"
            >
              Room scan by Zhou and Koltun, 2013
            </a>
          )}
          <details className="help">
            <summary>How to move</summary>
            <dl>
              <dt>Look around</dt>
              <dd>Drag</dd>
              <dt>Move closer</dt>
              <dd>Scroll or pinch</dd>
              <dt>Walk</dt>
              <dd>Click the room, then arrow keys</dd>
              <dt>Turn</dt>
              <dd>Shift and arrow keys</dd>
              <dt>Face a spot</dt>
              <dd>Double click it</dd>
              <dt>Start over</dt>
              <dd>Home key</dd>
            </dl>
          </details>
          <button className="quiet" onClick={controls.reset}>
            Reset view
          </button>
        </div>
        {backendEnabled && (
          // The memories panel says so when the room is lost.
          <PanelBoundary title="Timeline" silent>
            <Timeline />
          </PanelBoundary>
        )}
        {backendEnabled ? (
          <PanelBoundary title="Memories" className="words">
            <Memories />
          </PanelBoundary>
        ) : (
          <ExampleMemories />
        )}
        <SceneTools
          keep={
            backendEnabled && (
              <PanelBoundary title="Keeping this scene">
                <KeepOpenScene />
              </PanelBoundary>
            )
          }
        >
          {backendEnabled && (
            <PanelBoundary title="Saved scenes">
              <Scenes />
            </PanelBoundary>
          )}
        </SceneTools>
      </main>
    </RoomProvider>
  );
}
