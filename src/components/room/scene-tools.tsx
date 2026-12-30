"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import Alert from "../alert";
import CaptureReview from "../capture-review";
import Disclosure from "../disclosure";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";

/** The "Open a scene" panel. Children appear below the local file picker. */
export default function SceneTools({ children }: { children?: ReactNode }) {
  const { mode, status, error, open, showStudy } = useRoomState();
  return (
    <Disclosure title="Open a scene" group="room" className="tools">
      <div className="tools-panel">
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
            Opens .spz and .room.json files. The file stays on this device.
          </p>
          {error && <Alert>{error}</Alert>}
          <p role="status" className="hint">
            {status}
          </p>
          {mode !== "study" && (
            <button onClick={showStudy}>Return to room study</button>
          )}
        </section>
        {children}
        <ReferencePhotos />
        <CaptureReview />
        <CaptureGuide />
        <p className="hint">
          Setting up the app? <Link href="/connections">Connections</Link>
        </p>
      </div>
    </Disclosure>
  );
}
