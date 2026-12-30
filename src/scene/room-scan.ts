import * as THREE from "three";
import type { SplatDecoder } from "./local-scene";

/** The built-in room. scripts/room-scan/README.md says where it comes from. */
const FILE = "/rooms/lounge.spz";

/** How far the light reaches around a memory, in meters, and how fast it moves. */
const REACH = 0.9;
const LIGHT_MS = 900;
/** What is left of the room around it. */
const DIM = 0.25;

export type RoomScan = {
  object: THREE.Object3D;
  surfaceAt: (ray: THREE.Raycaster) => THREE.Vector3 | null;
  /** Lights one spot and dims the rest. Null lights the whole room again. */
  light: (position: number[] | null) => void;
  /** Moves the light along. True while there is something new to draw. */
  update: (jump: boolean) => boolean;
  dispose: () => void;
};

/** Loads the scan. Resolves to null if the viewer closed first, throws if it cannot load. */
export async function openRoomScan(
  splats: SplatDecoder,
): Promise<RoomScan | null> {
  const response = await fetch(FILE);
  if (!response.ok) throw new Error(`The room answered ${response.status}`);
  const opened = await splats.mesh(await response.arrayBuffer(), FILE);
  if (!opened) return null;
  const { splat, library } = opened;

  // Everything outside this ball is multiplied by its color.
  const shade = new library.SplatEditSdf({
    type: library.SplatEditSdfType.SPHERE,
    invert: true,
    radius: REACH,
    opacity: 1,
    color: new THREE.Color(1, 1, 1),
  });
  splat.add(
    new library.SplatEdit({
      rgbaBlendMode: library.SplatEditRgbaBlendMode.MULTIPLY,
      softEdge: 0.6,
      sdfs: [shade],
    }),
  );
  let level = 1,
    goal = 1,
    last = 0;

  return {
    object: splat,
    surfaceAt: (ray) => ray.intersectObject(splat)[0]?.point ?? null,
    light(position) {
      goal = position ? DIM : 1;
      if (!position) return;
      // From one memory to the next the light jumps while the camera walks.
      shade.position.fromArray(position);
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
      shade.color.setScalar(level);
      return true;
    },
    dispose: () => splat.dispose(),
  };
}
