import type * as THREE from "three";
import type { Cloud } from "./space";
import type { Pose, SceneMode } from "./types";

/** A decoded scene. The engine treats splats, points and the built-in room alike. */
export type OpenScene = {
  object: THREE.Object3D;
  mode: Exclude<SceneMode, "study" | "saved">;
  status: string;
  /** Splats or points in the file. */
  count: number;
  /** A sample of the solid parts, in the file's own coordinates. */
  cloud: Cloud;
  /** The view that came with the file. */
  startView?: Pose;
  /** Moves the scene from the file's coordinates into the room's. */
  place: (transform: THREE.Matrix4, size: number) => void;
  /** The nearest surface along a ray, in the room's coordinates. */
  surfaceAt: (ray: THREE.Raycaster, size: number) => THREE.Vector3 | null;
  /** Lights one spot and dims the rest. Null lights everything again. */
  light: (position: number[] | null, reach: number) => void;
  /** Moves the light along. True while there is something new to draw. */
  update: (jump: boolean) => boolean;
  dispose: () => void;
};

/** What is left of the room around a lit memory, and how fast that changes. */
const DIM = 0.25;
const LIGHT_MS = 900;

/** Fades between a fully lit room and one lit spot. */
export function createLight(
  moveTo: (position: number[], reach: number) => void,
  setLevel: (level: number) => void,
): Pick<OpenScene, "light" | "update"> {
  let level = 1,
    goal = 1,
    last = 0;
  return {
    light(position, reach) {
      goal = position ? DIM : 1;
      if (!position) return;
      // From one memory to the next the light jumps while the camera walks.
      moveTo(position, reach);
      if (level < 1) level = Math.max(level, 0.6);
    },
    update(jump) {
      const now = performance.now();
      const step = jump ? 1 : Math.min(100, now - last) / LIGHT_MS;
      last = now;
      if (level === goal) return false;
      level =
        level < goal
          ? Math.min(goal, level + step)
          : Math.max(goal, level - step);
      setLevel(level);
      return true;
    },
  };
}
