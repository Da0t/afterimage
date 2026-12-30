"use client";
import "./room.css";
import { useContext, useEffect, useMemo, useState } from "react";
import { useScene } from "@/scene/use-scene";
import Integrations from "./integrations";
import Memories from "../memories";
import ExampleMemories from "../memories/example-memories";
import { BackendEnabled } from "../providers";
import Scenes from "../scenes";
import Sharing from "../sharing";
import Timeline from "../timeline";
import PanelBoundary from "./panel-boundary";
import { RoomProvider, type OpenPanel, type RoomChoice } from "./room-context";
import SceneTools from "./scene-tools";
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
  const { host, overlay, controls } = useScene();
  const [choice, choose] = useState<RoomChoice>({});
  const [panel, openPanel] = useState<OpenPanel>(null);
  const [account, setAccount] = useState<HTMLElement | null>(null);
  const state = useMemo(
    () => ({ ...controls, choice, choose, account, panel, openPanel }),
    [controls, choice, account, panel],
  );
  const { mode, room, selectedId, draft } = controls;
  const inRoom = mode === "study";

  useEffect(() => {
    if (!inRoom) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || typing(e.target)) return;
      e.preventDefault();
      openPanel("find");
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [inRoom]);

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
      <main
        className="room"
        data-panel={!!panel}
        data-reading={!!selectedId && inRoom}
        data-writing={draft !== null}
      >
        <div className="picture" data-room={inRoom ? room : "ready"}>
          <div className="viewport" ref={host} />
          <Spots overlay={overlay} />
        </div>
        <header>
          <strong data-covers>Afterimage</strong>
          <nav aria-label="Room" data-covers>
            {backendEnabled && (
              <PanelBoundary title="Sharing">
                <Sharing />
              </PanelBoundary>
            )}
            {inRoom && toggle("find", "Find", "a memory")}
            {toggle("scenes", "Open", "a scene")}
            <div className="account" ref={setAccount} />
          </nav>
        </header>
        {controls.error && panel !== "scenes" ? (
          <p role="alert" className="room-note">
            {controls.error}
          </p>
        ) : (
          inRoom &&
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
          {inRoom && (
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
              {inRoom && (
                <>
                  <dt>Face a spot</dt>
                  <dd>Double click it</dd>
                </>
              )}
              <dt>Start over</dt>
              <dd>Home key</dd>
            </dl>
          </details>
          <button className="quiet" onClick={controls.reset}>
            Reset view
          </button>
        </div>
        <div className="timeline">
          {backendEnabled && (
            <PanelBoundary title="Timeline">
              <Timeline />
            </PanelBoundary>
          )}
        </div>
        {backendEnabled ? (
          <PanelBoundary title="Memories" className="words">
            <Memories />
          </PanelBoundary>
        ) : (
          <ExampleMemories />
        )}
        <SceneTools>
          {backendEnabled && (
            <PanelBoundary title="Saved scenes">
              <Scenes />
              <Integrations />
            </PanelBoundary>
          )}
        </SceneTools>
      </main>
    </RoomProvider>
  );
}
