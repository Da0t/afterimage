"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import PhotoChecks from "../capture";
import Disclosure from "../disclosure";
import { FileRow } from "../file-button";
import PhotoDrop from "./photo-drop";
import ArrangeScene from "./arrange-scene";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";
import SidePanel from "./side-panel";

/** The status before anything is opened, which needs no words in the panel. */
const IDLE = "No scene file selected";

/**
 * Bringing in your own room, beside the room so photos can be compared with it.
 * An opened scene file comes first, because what to do with it is the question.
 */
export default function SceneTools({
  keep,
  children,
}: {
  /** Storing the opened file, for members. */
  keep?: ReactNode;
  children?: ReactNode;
}) {
  const {
    file,
    mode,
    choice,
    status,
    error,
    openFiles,
    closeFile,
    photoRooms,
  } = useRoomState();
  const inScene = !!file && !photoRooms.openId;
  return (
    <SidePanel name="scenes" title="Turn a photo into a room">
      <section className="scene-now">
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <p role="status" className="scene-status">
          {/* The caption of a room made from a photo says where someone is. */}
          {mode !== "saved" && status !== IDLE && !photoRooms.openId && status}
        </p>
        {inScene && (
          <button onClick={closeFile}>
            {choice.versionId ? "Back to the room" : "Back to the lounge"}
          </button>
        )}
      </section>
      {inScene && keep}
      {inScene && <ArrangeScene />}
      <PhotoDrop />
      {!inScene && <ArrangeScene />}
      <div className="rows">
        <CaptureGuide />
        <PhotoChecks />
        <Disclosure title="Open a scene file">
          <FileRow
            label="Choose a scene file"
            note="An .spz or .room.json made elsewhere. Add its view.json if it has one."
            accept=".spz,.room.json,.json"
            multiple
            onChoose={(files) => void openFiles(files)}
          >
            Choose
          </FileRow>
        </Disclosure>
        <Disclosure title="Compare with photos">
          <ReferencePhotos />
        </Disclosure>
      </div>
      {children}
      <p className="hint">
        <Link href="/connections">Connected services</Link>
      </p>
    </SidePanel>
  );
}
