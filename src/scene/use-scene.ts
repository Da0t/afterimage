"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSceneEngine } from "./engine";
import { validateScene } from "./limits";
import type { SceneEngine, SceneMarker, SceneMode, Viewpoint } from "./types";

/** Runs the scene inside `host` and exposes it as React state and stable actions. */
export function useScene() {
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<SceneEngine | null>(null);
  // Markers can arrive before the engine exists, so the latest ones are kept.
  const markers = useRef<SceneMarker[]>([]);
  const [mode, setMode] = useState<SceneMode>("study");
  const [status, setStatus] = useState("No scene file selected");
  const [error, setError] = useState("");
  const [selectedId, select] = useState("");

  useEffect(() => {
    let created: SceneEngine;
    try {
      created = createSceneEngine(host.current!, {
        onMode: setMode,
        onStatus: setStatus,
        onError: setError,
        onSelectMarker: select,
      });
    } catch {
      queueMicrotask(() =>
        setError(
          "WebGL is unavailable. Try a browser with hardware acceleration enabled.",
        ),
      );
      return;
    }
    created.setMarkers(markers.current);
    engine.current = created;
    return () => {
      engine.current = null;
      created.dispose();
    };
  }, []);

  useEffect(() => engine.current?.select(selectedId), [selectedId]);

  const setMarkers = useCallback((items: SceneMarker[]) => {
    markers.current = items;
    engine.current?.setMarkers(items);
  }, []);
  const open = useCallback((file: File) => {
    const problem = validateScene(file);
    if (problem) setError(problem);
    else void engine.current?.open(file);
  }, []);
  const showStudy = useCallback(() => engine.current?.showStudy(), []);
  const reset = useCallback(() => engine.current?.reset(), []);
  const focus = useCallback(
    (view: Viewpoint) => engine.current?.focus(view),
    [],
  );
  const capture = useCallback(() => engine.current?.capture() ?? null, []);

  const controls = useMemo(
    () => ({
      mode,
      status,
      error,
      setError,
      /** The memory selected in the room or in a list. */
      selectedId,
      select,
      setMarkers,
      open,
      showStudy,
      reset,
      focus,
      capture,
    }),
    [
      mode,
      status,
      error,
      selectedId,
      setMarkers,
      open,
      showStudy,
      reset,
      focus,
      capture,
    ],
  );
  return { host, controls };
}
export type SceneControls = ReturnType<typeof useScene>["controls"];
