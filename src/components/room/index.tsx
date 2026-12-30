"use client";
import "./room.css";
import { RotateCcw } from "lucide-react";
import { useContext, useMemo, useState } from "react";
import { useScene } from "@/scene/use-scene";
import Memories from "../memories";
import Disclosure from "../disclosure";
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
 * sharing in the header, scenes in the tools panel, memories beside the room
 * and the timeline in the bar below it. Slots read what they need with useRoom and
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
      <main className="room">
        <header>
          <div className="brand">Afterimage</div>
          <div className="place">
            {label.title}
            <span>{label.place}</span>
          </div>
          <SceneTools>
            {backendEnabled && (
              <PanelBoundary title="Saved scenes">
                <Scenes />
              </PanelBoundary>
            )}
          </SceneTools>
          {backendEnabled && (
            <PanelBoundary title="Sharing">
              <Sharing />
            </PanelBoundary>
          )}
        </header>
        <div className="viewport" ref={host} />
        <footer>
          <p className="scene-caption">{label.caption}</p>
          {backendEnabled && (
            <PanelBoundary title="Timeline">
              <Timeline />
            </PanelBoundary>
          )}
          <button className="plain" onClick={controls.reset}>
            <RotateCcw size={16} strokeWidth={1.5} aria-hidden />
            Reset view
          </button>
          <Disclosure
            title="Navigation"
            group="room"
            className="navigation-help"
          >
            <div>
              <dl>
                <dt>Look around</dt>
                <dd>Drag</dd>
                <dt>Move closer</dt>
                <dd>Scroll or pinch</dd>
                <dt>Walk</dt>
                <dd>Click the room, then use the arrow keys</dd>
                <dt>Start over</dt>
                <dd>Home key</dd>
                <dt>Choose a spot</dt>
                <dd>
                  {controls.mode === "study"
                    ? "Double click the floor"
                    : "Not available for files you open"}
                </dd>
              </dl>
            </div>
          </Disclosure>
        </footer>
        {backendEnabled && (
          <PanelBoundary title="Memories" className="memories">
            <Memories />
          </PanelBoundary>
        )}
      </main>
    </RoomProvider>
  );
}
