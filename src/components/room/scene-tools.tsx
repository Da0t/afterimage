"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import CaptureReview from "../capture-review";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";
import SidePanel from "./side-panel";

/** Bringing in your own room, beside the room so photos can be compared with it. */
export default function SceneTools({ children }: { children?: ReactNode }) {
  const { mode, status, error, open, showStudy } = useRoomState();
  return (
    <SidePanel name="scenes" title="Bring in your own room">
      <section>
        <label className="upload">
          Choose a scene file
          <input
            type="file"
            accept=".spz,.room.json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) open(file);
              e.target.value = "";
            }}
          />
        </label>
        <p className="hint">
          An .spz or .room.json file. It stays on this device.
        </p>
        {error && (
          <p role="alert" className="problem">
            {error}
          </p>
        )}
        <p role="status" className="scene-status">
          {status}
        </p>
        {mode !== "study" && (
          <button onClick={showStudy}>Back to the lounge</button>
        )}
      </section>
      {children}
      <ReferencePhotos />
      <CaptureGuide />
      <CaptureReview />
      <p className="hint">
        <Link href="/connections">Connections</Link> lists the services this
        copy can use.
      </p>
    </SidePanel>
  );
}
