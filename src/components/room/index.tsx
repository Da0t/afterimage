"use client";
import "./room.css";
import { useContext, useMemo, useState } from "react";
import { useScene } from "@/scene/use-scene";
import Memories from "../memories";
import { BackendEnabled } from "../providers";
import Scenes from "../scenes";
import Sharing from "../sharing";
import Timeline from "../timeline";
import PanelBoundary from "./panel-boundary";
import { RoomProvider, type RoomChoice } from "./room-context";
import SceneTools from "./scene-tools";

const labels = {
  study: {
    place: "Synthetic room",
    title: "Room study",
    caption: "Synthetic geometry, not a reconstruction.",
  },
  points: {
    place: "Sparse photo reconstruction",
    title: "Local scene",
    caption: "Measured photo points. No inferred surfaces.",
  },
  local: {
    place: "Local scene",
    title: "Local scene",
    caption: "Opened locally. No media uploaded.",
  },
};

/**
 * The page around the scene. Each feature fills one slot from its own folder:
 * sharing in the header, scenes in the tools panel, memories on the left and
 * the timeline in the footer. Slots read what they need with useRoom and
 * useRoomState, so a feature can change without touching this file.
 */
export default function Room() {
  const backendEnabled = useContext(BackendEnabled);
  const { host, controls } = useScene();
  const [choice, choose] = useState<RoomChoice>({});
  const state = useMemo(
    () => ({ ...controls, choice, choose }),
    [controls, choice],
  );
  const label = labels[controls.mode];
  return (
    <RoomProvider value={state}>
      <main>
        <div className="viewport" ref={host} />
        <header>
          <div className="brand">Afterimage</div>
          <div className="place">
            Room study
            <span>{label.place}</span>
          </div>
          <span className="header-spacer" />
          {backendEnabled && (
            <PanelBoundary title="Sharing">
              <Sharing />
            </PanelBoundary>
          )}
          <a className="setup-link" href="/connections">
            Connections
          </a>
          <button onClick={controls.reset}>Reset view</button>
        </header>
        <SceneTools>
          {backendEnabled && (
            <PanelBoundary title="Saved scenes">
              <Scenes />
            </PanelBoundary>
          )}
        </SceneTools>
        {backendEnabled && (
          <PanelBoundary title="Memories" className="memories">
            <Memories />
          </PanelBoundary>
        )}
        <footer>
          <div className="scene-caption">
            <span>{label.title}</span>
            <p>{label.caption}</p>
          </div>
          {backendEnabled && (
            <PanelBoundary title="Timeline">
              <Timeline />
            </PanelBoundary>
          )}
          <details className="navigation-help">
            <summary>Navigation</summary>
            <div>
              <p>Drag to look around. Scroll to zoom.</p>
              <p>Focus the room to use arrow keys. Press Home to reset.</p>
              <p>
                {controls.mode === "study"
                  ? "Double click the floor to choose a spot."
                  : "Picking and saved memories are unavailable for local files."}
              </p>
            </div>
          </details>
        </footer>
      </main>
    </RoomProvider>
  );
}
