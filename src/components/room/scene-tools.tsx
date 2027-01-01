"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import PhotoChecks from "../capture";
import PhotoDrop from "./photo-drop";
import ArrangeScene from "./arrange-scene";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";
import SidePanel from "./side-panel";

/** The status before anything is opened, which needs no words in the panel. */
const IDLE = "No scene file selected";

/** Bringing in your own room, beside the room so photos can be compared with it. */
export default function SceneTools({ children }: { children?: ReactNode }) {
  const { file, mode, choice, status, error, openFiles, closeFile } =
    useRoomState();
  return (
    <SidePanel name="scenes" title="Turn a photo into a room">
      <section>
        <PhotoDrop />
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <p role="status" className="scene-status">
          {mode !== "saved" && status !== IDLE && status}
        </p>
        {file && (
          <button onClick={closeFile}>
            {choice.versionId ? "Back to the room" : "Back to the lounge"}
          </button>
        )}
      </section>
      <p>
        Have many photos of the same room? <Link href="/build-room">Build a room you can walk through</Link>.
      </p>
      <details className="more-tools">
        <summary>More ways to bring in a room</summary>
        <label className="upload">
          Choose a scene file
          <input
            type="file"
            accept=".spz,.room.json,.json"
            multiple
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (files.length) openFiles(files);
            }}
          />
        </label>
        <p className="hint">
          For a room made elsewhere: an .spz or .room.json file, with its
          view.json if it has one. Files stay on this device unless you keep
          them in your room.
        </p>
        <ReferencePhotos />
        <CaptureGuide />
        <PhotoChecks />
      </details>
      <ArrangeScene />
      {children}
      <p className="hint">
        <Link href="/connections">Connections</Link> lists the services this
        copy can use.
      </p>
    </SidePanel>
  );
}
