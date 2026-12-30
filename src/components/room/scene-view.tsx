"use client";
import "./scene-view.css";
import Image from "next/image";
import { useEffect, useState } from "react";
import type { SceneStats } from "@/scene/types";
import { useRoomState } from "./room-context";

/** What stands over the 3D view: a photo in its place, a request, the readout. */
export default function SceneView() {
  const { photo, leveling, levelingProblem, endLeveling } = useRoomState();
  useEffect(() => {
    if (!leveling) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only the leveling ends, not the panel it was started from.
      e.stopPropagation();
      endLeveling();
    };
    addEventListener("keydown", key, { capture: true });
    return () => removeEventListener("keydown", key, { capture: true });
  }, [leveling, endLeveling]);
  return (
    <>
      {photo && (
        <Image
          className="scene-photo"
          src={photo}
          alt="A photo of this place. The 3D scene could not open."
          fill
          unoptimized
        />
      )}
      {leveling && (
        <p role="status" className="leveling" data-covers>
          {levelingProblem || "Click the floor to make it level."}
          <button onClick={endLeveling}>Cancel</button>
        </p>
      )}
      <Speed />
    </>
  );
}

/** Load time and frame rate, at addresses that end in ?speed. */
function Speed() {
  const { stats } = useRoomState();
  const [now, setNow] = useState<SceneStats | null>(null);
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("speed")) return;
    const timer = setInterval(() => setNow(stats()), 500);
    return () => clearInterval(timer);
  }, [stats]);
  if (!now) return null;
  return (
    <output className="speed">
      {now.loadMs === null
        ? "Loading"
        : `Loaded in ${(now.loadMs / 1000).toFixed(1)} s`}
      <br />
      {now.framesPerSecond === null
        ? "Move the view to measure"
        : `${Math.round(now.framesPerSecond)} frames a second`}
      <br />
      {now.count.toLocaleString("en")} dots, quality step {now.qualityStep}, ×
      {now.pixelRatio}
      <br />
      {now.graphics}
    </output>
  );
}
