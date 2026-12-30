"use client";
import { reportViewerFailure } from "@/lib/report-viewer-error";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSceneEngine } from "./engine";
import { validateScene } from "./limits";
import type {
  RoomStatus,
  SceneEngine,
  SceneMarker,
  SceneMode,
  Viewpoint,
} from "./types";

/** Runs the scene in `host`, with labels in `overlay`, as React state and stable actions. */
export function useScene() {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<SceneEngine | null>(null);
  // Markers can arrive before the engine exists, so the latest ones are kept.
  const latestMarkers = useRef<SceneMarker[]>([]);
  const overlay = useRef<HTMLDivElement>(null);
  const [markers, showMarkers] = useState<SceneMarker[]>([]);
  const [draft, setDraft] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomStatus>("loading");
  const [mode, setMode] = useState<SceneMode>("study");
  const [status, setStatus] = useState("No scene file selected");
  const [error, setError] = useState("");
  const [selectedId, select] = useState("");

  useEffect(() => {
    let created: SceneEngine;
    try {
      created = createSceneEngine(host.current!, overlay.current!, {
        onRoom: setRoom,
        onMode: setMode,
        onStatus: setStatus,
        onError: (message) => {
          setError(message);
          if (message) reportViewerFailure();
        },
      });
    } catch {
      queueMicrotask(() => {
        setRoom("failed");
        setError(
          "WebGL is unavailable. Try a browser with hardware acceleration enabled.",
        );
      });
      return;
    }
    created.setMarkers(latestMarkers.current);
    engine.current = created;
    return () => {
      engine.current = null;
      created.dispose();
    };
  }, []);

  useEffect(() => engine.current?.select(selectedId), [selectedId]);

  const placing = draft !== null;
  useEffect(() => engine.current?.setPlacing(placing), [placing]);

  const setMarkers = useCallback((items: SceneMarker[]) => {
    latestMarkers.current = items;
    showMarkers(items);
    engine.current?.setMarkers(items);
  }, []);
  const open = useCallback((file: File) => {
    const problem = validateScene(file);
    if (problem) setError(problem);
    else void engine.current?.open(file);
  }, []);
  const retryRoom = useCallback(() => engine.current?.retryRoom(), []);
  const showStudy = useCallback(() => engine.current?.showStudy(), []);
  const reset = useCallback(() => engine.current?.reset(), []);
  const focus = useCallback(
    (view: Viewpoint) => engine.current?.focus(view),
    [],
  );
  const capture = useCallback(() => engine.current?.capture() ?? null, []);

  const controls = useMemo(
    () => ({
      room,
      retryRoom,
      mode,
      status,
      error,
      setError,
      /** The memory selected in the room or in a list. */
      selectedId,
      select,
      markers,
      setMarkers,
      /** The words being written, shown at the spot in view. Null when nobody is writing. */
      draft,
      setDraft,
      open,
      showStudy,
      reset,
      focus,
      capture,
    }),
    [
      room,
      retryRoom,
      mode,
      status,
      error,
      selectedId,
      markers,
      setMarkers,
      draft,
      open,
      showStudy,
      reset,
      focus,
      capture,
    ],
  );
  return { host, overlay, controls };
}
export type SceneControls = ReturnType<typeof useScene>["controls"];
