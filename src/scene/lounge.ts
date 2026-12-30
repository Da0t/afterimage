import * as THREE from "three";
import type { OpenScene } from "./open-scene";
import type { Space } from "./space";
import type { Splats } from "./splats";
import type { Arrangement } from "./types";

/** The built-in room. scripts/room-scan/README.md says where it comes from. */
const FILE = "/rooms/lounge.spz";

export const LOUNGE: Arrangement = {
  transform: [...new THREE.Matrix4().elements],
  /** By the open side of the room, facing the noticeboard. */
  startView: { camera: [2.15, 1.85, 2.75], target: [-0.15, 0.62, -0.75] },
};

/** The scan has no ceiling and no fourth wall, so views stop short of them. */
export const LOUNGE_SPACE: Space = {
  box: new THREE.Box3(
    new THREE.Vector3(-2.55, 0, -1.75),
    new THREE.Vector3(2.55, 2, 0.7),
  ),
  size: 5.1,
  // Narrow screens start well back on the open side.
  bounds: new THREE.Box3(
    new THREE.Vector3(-3.6, 0.3, -1.4),
    new THREE.Vector3(4.2, 3, 5.6),
  ),
};

/** Loads the scan. Resolves to null if the viewer closed first, throws if it cannot load. */
export async function openLounge(splats: Splats): Promise<OpenScene | null> {
  const response = await fetch(FILE);
  if (!response.ok) throw new Error(`The room answered ${response.status}`);
  return splats.open(await response.arrayBuffer(), FILE);
}
