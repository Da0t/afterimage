"use client";
import type { ReactNode } from "react";
import CaptureReview from "../capture-review";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";

/** The "Open a scene" panel. Children appear below the local file picker. */
export default function SceneTools({ children }: { children?: ReactNode }) {
  const { mode, status, error, open, showStudy } = useRoomState();
  return (
    <details className="tools">
      <summary>Open a scene</summary>
      <div className="tool-content">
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
        {mode !== "study" && (
          <button onClick={showStudy}>Return to room study</button>
        )}
        <p>SPZ splats and local reconstruction files (.room.json).</p>
        <p>No uploads. Your file stays in this browser.</p>
        {children}
        <ReferencePhotos />
        <CaptureReview />
        <CaptureGuide />
        <p role="status">{status}</p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
