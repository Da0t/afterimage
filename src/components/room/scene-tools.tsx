"use client";
import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import CaptureReview from "../capture-review";
import CaptureGuide from "./capture-guide";
import ReferencePhotos from "./reference-photos";
import { useRoomState } from "./room-context";

/**
 * The panel for bringing in your own room. It takes its own column, so photos
 * can be compared with the room. It stays mounted, so closing it loses nothing.
 */
export default function SceneTools({
  open: shown,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children?: ReactNode;
}) {
  const { mode, status, error, open, showStudy } = useRoomState();
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (shown) close.current?.focus({ preventScroll: true });
  }, [shown]);
  return (
    <aside
      id="tools"
      className="tools"
      aria-label="Open a scene"
      hidden={!shown}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        onClose();
        document.querySelector<HTMLElement>('[aria-controls="tools"]')?.focus();
      }}
    >
      <div className="tools-heading">
        <h2>Bring in your own room</h2>
        <button ref={close} className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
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
          <button onClick={showStudy}>Return to the model room</button>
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
    </aside>
  );
}
