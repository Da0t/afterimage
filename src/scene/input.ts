import * as THREE from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { clampPosition } from "./limits";

/** Longest pointer travel, in pixels, that still counts as a click. */
const CLICK_TRAVEL = 5;

const STEPS: Record<string, [x: number, z: number]> = {
  ArrowUp: [0, -0.18],
  ArrowDown: [0, 0.18],
  ArrowLeft: [-0.18, 0],
  ArrowRight: [0.18, 0],
};

/** Keyboard movement and picking. Orbit and zoom belong to OrbitControls. */
export function attachInput(
  canvas: HTMLCanvasElement,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  handlers: {
    onReset: () => void;
    /** Runs before each keyboard step. */
    onMove: () => void;
    onClick: (ray: THREE.Raycaster) => void;
    onDoubleClick: (ray: THREE.Raycaster) => void;
  },
) {
  const rayAt = (e: MouseEvent) => {
    const rect = canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(
      new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        (-(e.clientY - rect.top) / rect.height) * 2 + 1,
      ),
      camera,
    );
    return ray;
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === "Home") {
      handlers.onReset();
      return;
    }
    const step = STEPS[e.key];
    if (!step) return;
    e.preventDefault();
    handlers.onMove();
    for (const point of [camera.position, controls.target]) {
      point.x = clampPosition(point.x + step[0]);
      point.z = clampPosition(point.z + step[1]);
    }
  };
  let downX = 0,
    downY = 0;
  const down = (e: PointerEvent) => {
    downX = e.clientX;
    downY = e.clientY;
  };
  const up = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - downX, e.clientY - downY) <= CLICK_TRAVEL)
      handlers.onClick(rayAt(e));
  };
  const doubleClick = (e: MouseEvent) => handlers.onDoubleClick(rayAt(e));

  canvas.addEventListener("keydown", key);
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("dblclick", doubleClick);
  return () => {
    canvas.removeEventListener("keydown", key);
    canvas.removeEventListener("pointerdown", down);
    canvas.removeEventListener("pointerup", up);
    canvas.removeEventListener("dblclick", doubleClick);
  };
}
