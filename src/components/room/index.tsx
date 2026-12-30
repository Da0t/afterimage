"use client";
import "./room.css";
import { useContext, useMemo, useState } from "react";
import { useScene } from "@/scene/use-scene";
import Memories from "../memories";
import ExampleMemories from "../memories/example-memories";
import { BackendEnabled } from "../providers";
import Scenes from "../scenes";
import Sharing from "../sharing";
import Timeline from "../timeline";
import PanelBoundary from "./panel-boundary";
import { RoomProvider, type RoomChoice } from "./room-context";
import SceneTools from "./scene-tools";
import Spots from "./spots";

/** What is in the picture, and an honest credit for how it was made. */
const labels = {
  study: { place: "Living room", credit: "A model, not a scan" },
  points: {
    place: "Your scene",
    credit: "Measured points, nothing filled in",
  },
  local: { place: "Your scene", credit: "Opened from this device" },
};

/**
 * One picture and its caption. The room is the picture. Everything said about
 * it, read or written, happens in the caption underneath, so nothing has to
 * cover the room. Each feature fills one slot from its own folder: sharing in
 * the header, scenes in the side panel, the timeline and memories under the
 * picture. Slots read what they need with useRoom and useRoomState.
 */
export default function Room() {
  const backendEnabled = useContext(BackendEnabled);
  const { host, overlay, controls } = useScene();
  const [choice, choose] = useState<RoomChoice>({});
  const [toolsOpen, setToolsOpen] = useState(false);
  const [account, setAccount] = useState<HTMLElement | null>(null);
  const state = useMemo(
    () => ({ ...controls, choice, choose, account }),
    [controls, choice, account],
  );
  const label = labels[controls.mode];
  return (
    <RoomProvider value={state}>
      <main className="room" data-tools={toolsOpen}>
        <header>
          <strong>Afterimage</strong>
          <p className="place">{label.place}</p>
          {backendEnabled && (
            <PanelBoundary title="Sharing">
              <Sharing />
            </PanelBoundary>
          )}
          <button
            className="quiet"
            aria-expanded={toolsOpen}
            aria-controls="tools"
            onClick={() => setToolsOpen(!toolsOpen)}
          >
            Open a scene
          </button>
          <div className="account" ref={setAccount} />
        </header>
        <div className="picture">
          <div className="viewport" ref={host} />
          <Spots overlay={overlay} />
          {controls.error && !toolsOpen && (
            <p role="alert" className="picture-problem">
              {controls.error}
            </p>
          )}
          <p className="credit">{label.credit}</p>
          <div className="view-controls">
            <details className="help">
              <summary>How to move</summary>
              <dl>
                <dt>Look around</dt>
                <dd>Drag</dd>
                <dt>Move closer</dt>
                <dd>Scroll or pinch</dd>
                <dt>Walk</dt>
                <dd>Click the room, then use the arrow keys</dd>
                {controls.mode === "study" && (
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
        </div>
        <SceneTools open={toolsOpen} onClose={() => setToolsOpen(false)}>
          {backendEnabled && (
            <PanelBoundary title="Saved scenes">
              <Scenes />
            </PanelBoundary>
          )}
        </SceneTools>
        <div className="timeline">
          {backendEnabled && (
            <PanelBoundary title="Timeline">
              <Timeline />
            </PanelBoundary>
          )}
        </div>
        {backendEnabled ? (
          <PanelBoundary title="Memories" className="band-problem">
            <Memories />
          </PanelBoundary>
        ) : (
          <ExampleMemories />
        )}
      </main>
    </RoomProvider>
  );
}
