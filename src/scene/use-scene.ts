"use client";
import { reportFailure } from "@/lib/report-failure";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSceneEngine } from "./engine";
import { isViewFile, validateScene } from "./limits";
import { poseSchema } from "./point-format";
import { fingerprint, recall, remember } from "./remembered";
import type {
  Arrangement,
  OpenOptions,
  Pose,
  RoomStatus,
  SceneEngine,
  SceneMarker,
  SceneMode,
} from "./types";

/** A browser that keeps taking the graphics away is asked no further. */
const MOST_RESTARTS = 2;

type Opened = { file: File; options: OpenOptions; key?: string };

/**
 * Runs the scene in `host`, with labels in `overlay`, as React state and stable
 * actions. With `hold`, the lounge waits until showStudy is called, so a room
 * with its own scene never shows it first.
 */
export function useScene({ hold = false } = {}) {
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
  const [photo, setPhoto] = useState("");
  const [leveling, setLeveling] = useState(false);
  const [levelingProblem, setLevelingProblem] = useState("");
  /** Earlier arrangements of the open file, for undo. */
  const [earlier, setEarlier] = useState<Arrangement[]>([]);

  /** The file on screen, to open it again if the graphics are lost. */
  const opened = useRef<Opened | null>(null);
  const beforeLeveling = useRef<Arrangement | null>(null);
  const holding = useRef(hold);
  const restarts = useRef(0);
  const [attempt, restart] = useState(0);

  useEffect(() => {
    let created: SceneEngine;
    try {
      created = createSceneEngine(
        host.current!,
        overlay.current!,
        {
          onRoom(next) {
            setRoom(next);
            if (next === "failed")
              reportFailure("viewer.failed", "built-in-room");
          },
          onMode: setMode,
          onStatus: setStatus,
          onError: (message) => {
            setError(message);
            if (message) reportFailure("viewer.failed", "scene-file");
          },
          onPhoto: setPhoto,
          onLeveled(problem) {
            setLevelingProblem(problem);
            if (problem) return;
            const before = beforeLeveling.current;
            if (before) setEarlier((list) => [...list, before]);
            setLeveling(false);
          },
          onArrange(arrangement) {
            const now = opened.current;
            if (!now) return;
            now.options = { ...now.options, arrangement };
            if (now.key) remember(now.key, arrangement);
          },
          onLost() {
            if (restarts.current++ < MOST_RESTARTS) restart((n) => n + 1);
            else {
              setRoom("failed");
              setPhoto(opened.current?.options.photo ?? "");
              setError("The 3D view stopped. Reload the page to try again.");
              reportFailure("viewer.failed", "graphics-lost");
            }
          },
        },
        holding.current || !!opened.current,
      );
    } catch {
      reportFailure("viewer.failed", "no-graphics");
      queueMicrotask(() => {
        setRoom("failed");
        setPhoto(opened.current?.options.photo ?? "");
        setError(
          "WebGL is unavailable. Try a browser with hardware acceleration enabled.",
        );
      });
      return;
    }
    created.setMarkers(latestMarkers.current);
    engine.current = created;
    const again = opened.current;
    if (again) void created.open(again.file, again.options);
    return () => {
      engine.current = null;
      created.dispose();
    };
  }, [attempt]);

  useEffect(() => engine.current?.select(selectedId), [selectedId, attempt]);

  const placing = draft !== null;
  useEffect(() => engine.current?.setPlacing(placing), [placing, attempt]);
  useEffect(() => engine.current?.setLeveling(leveling), [leveling, attempt]);

  const setMarkers = useCallback((items: SceneMarker[]) => {
    latestMarkers.current = items;
    showMarkers(items);
    engine.current?.setMarkers(items);
  }, []);

  const latestOpen = useRef(0);
  const openFile = useCallback(
    async (file: File, given: OpenOptions, viewWithFile?: Pose) => {
      const ticket = ++latestOpen.current;
      const problem = validateScene(file);
      if (problem) {
        setError(problem);
        return false;
      }
      let key: string | undefined,
        { arrangement } = given;
      if (!given.saved && !arrangement) {
        key = await fingerprint(file).catch(() => undefined);
        if (ticket !== latestOpen.current) return false;
        // What someone chose on this device wins over the view that came along.
        arrangement =
          (key ? recall(key) : undefined) ??
          (viewWithFile && { startView: viewWithFile });
      }
      const options = { ...given, arrangement };
      if (!engine.current) {
        // Without 3D, a photo of the place is still worth showing.
        if (options.photo) {
          opened.current = { file, options, key };
          setPhoto(options.photo);
          setMode(options.saved ? "saved" : "local");
        }
        return false;
      }
      const done = await engine.current.open(file, options);
      if (ticket !== latestOpen.current) return done;
      if (done) {
        opened.current = { file, options, key };
        setLeveling(false);
        setEarlier([]);
      } else if (options.photo) {
        opened.current = null;
        // The photo stands for this scene, so the lounge must not follow it.
        holding.current = true;
      }
      return done;
    },
    [],
  );
  /** Opens a scene file. Resolves to whether it is on screen. */
  const open = useCallback(
    (file: File, options: OpenOptions = {}) => openFile(file, options),
    [openFile],
  );

  /**
   * Opens what someone picked: a scene, its view.json, or both together. Resolves
   * to the scene file when it opened.
   */
  const openPicked = useCallback(
    async (
      files: File[],
      options: OpenOptions = {},
    ): Promise<File | null> => {
      const views = files.filter(isViewFile),
        scenes = files.filter((file) => !isViewFile(file));
      if (scenes.length > 1 || views.length > 1) {
        setError("Choose one scene at a time.");
        return null;
      }
      let view: Pose | undefined;
      if (views.length)
        try {
          view = poseSchema.parse(JSON.parse(await views[0].text()));
        } catch {
          setError("This view file cannot be read.");
          return null;
        }
      if (scenes.length)
        return (await openFile(scenes[0], options, view)) ? scenes[0] : null;
      if (view && engine.current?.arrangement()) {
        setError("");
        engine.current.setStartView(view);
      } else if (view) setError("Open the scene first, then its view file.");
      return null;
    },
    [openFile],
  );

  const retryRoom = useCallback(() => engine.current?.retryRoom(), []);
  const showStudy = useCallback(() => {
    latestOpen.current++;
    holding.current = false;
    opened.current = null;
    setLeveling(false);
    setEarlier([]);
    if (engine.current) engine.current.showStudy();
    else {
      setMode("study");
      setPhoto("");
    }
  }, []);
  const reset = useCallback(() => engine.current?.reset(), []);
  const focus = useCallback((view: Pose) => engine.current?.focus(view), []);
  const lean = useCallback(
    (sideways: number, upwards: number) =>
      engine.current?.lean(sideways, upwards) ?? false,
    [],
  );
  const capture = useCallback(() => engine.current?.capture() ?? null, []);
  const moveSpot = useCallback(
    (steps: number) => engine.current?.moveSpot(steps),
    [],
  );
  const arrangement = useCallback(
    () => engine.current?.arrangement() ?? null,
    [],
  );
  const setStartView = useCallback(() => engine.current?.setStartView(), []);
  const stats = useCallback(() => engine.current?.stats() ?? null, []);

  const turnOver = useCallback(() => {
    const before = engine.current?.arrangement();
    if (!before) return;
    setEarlier((list) => [...list, before]);
    engine.current!.turnOver();
  }, []);
  /** The next click on the floor makes it level. */
  const beginLeveling = useCallback(() => {
    const before = engine.current?.arrangement();
    if (!before) return;
    beforeLeveling.current = before;
    setLevelingProblem("");
    setLeveling(true);
  }, []);
  const endLeveling = useCallback(() => setLeveling(false), []);
  const undoTurn = useCallback(() => {
    const before = earlier.at(-1);
    if (!before) return;
    setEarlier(earlier.slice(0, -1));
    engine.current?.setArrangement(before);
  }, [earlier]);

  const controls = useMemo(
    () => ({
      room,
      retryRoom,
      mode,
      status,
      error,
      setError,
      /** Shown in place of the scene when it cannot open. Empty when it can. */
      photo,
      /** The memory selected in the room or in a list. */
      selectedId,
      select,
      markers,
      setMarkers,
      /** The words being written, shown at the spot in view. Null when nobody is writing. */
      draft,
      setDraft,
      /** Moves the spot in view away from the camera, or closer when negative. */
      moveSpot,
      open,
      openPicked,
      showStudy,
      reset,
      focus,
      lean,
      capture,
      /** How the open file stands, to store with it. Null in the lounge. */
      arrangement,
      setStartView,
      turnOver,
      leveling,
      levelingProblem,
      beginLeveling,
      endLeveling,
      canUndoTurn: earlier.length > 0,
      undoTurn,
      stats,
    }),
    [
      room,
      retryRoom,
      mode,
      status,
      error,
      photo,
      selectedId,
      markers,
      setMarkers,
      draft,
      moveSpot,
      open,
      openPicked,
      showStudy,
      reset,
      focus,
      lean,
      capture,
      arrangement,
      setStartView,
      turnOver,
      leveling,
      levelingProblem,
      beginLeveling,
      endLeveling,
      earlier,
      undoTurn,
      stats,
    ],
  );
  return { host, overlay, controls };
}
export type SceneControls = ReturnType<typeof useScene>["controls"];
