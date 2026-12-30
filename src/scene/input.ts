import * as THREE from "three";

/** Longest pointer travel, in pixels, that still counts as a click. */
const CLICK_TRAVEL = 6;
/** A second click this soon and this near makes a double click. */
const DOUBLE_MS = 350;
const DOUBLE_TRAVEL = 28;

/** One press is one step. Holding walks on, after a moment, at a walking pace. */
const HOLD_MS = 220;
const STEPS_PER_SECOND = 9;

type Motion = "ahead" | "back" | "left" | "right";
const KEYS: Record<string, Motion> = {
  ArrowUp: "ahead",
  ArrowDown: "back",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "ahead",
  KeyS: "back",
  KeyA: "left",
  KeyD: "right",
};

/** Steps asked for since the last frame. */
export type Steps = {
  ahead: number;
  right: number;
  turnRight: number;
  turnUp: number;
};

/**
 * Keyboard movement and picking, by mouse, pen or finger. Orbit, pinch and zoom
 * belong to OrbitControls.
 */
export function attachInput(
  canvas: HTMLCanvasElement,
  camera: THREE.Camera,
  handlers: {
    onReset: () => void;
    /** Runs when a movement key goes down. */
    onMove: () => void;
    onClick: (ray: THREE.Raycaster) => void;
    onDoubleClick: (ray: THREE.Raycaster) => void;
    /** The spot in the middle of the view, chosen with Enter. */
    onEnter: () => void;
  },
) {
  const rayAt = (e: PointerEvent) => {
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

  const held = new Map<string, { motion: Motion; since: number }>();
  let shifted = false;
  let steps: Steps = { ahead: 0, right: 0, turnRight: 0, turnUp: 0 };
  const add = (motion: Motion, amount: number) => {
    if (motion === "ahead" || motion === "back")
      steps[shifted ? "turnUp" : "ahead"] +=
        motion === "ahead" ? amount : -amount;
    else
      steps[shifted ? "turnRight" : "right"] +=
        motion === "right" ? amount : -amount;
  };
  const release = () => held.clear();

  const key = (e: KeyboardEvent) => {
    shifted = e.shiftKey;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Home") {
      e.preventDefault();
      handlers.onReset();
      return;
    }
    if (e.key === "Enter") {
      handlers.onEnter();
      return;
    }
    const motion = KEYS[e.code] ?? KEYS[e.key];
    if (!motion) return;
    e.preventDefault();
    if (e.repeat || held.has(e.code)) return;
    held.set(e.code, { motion, since: performance.now() });
    handlers.onMove();
    add(motion, 1);
  };
  const keyUp = (e: KeyboardEvent) => {
    shifted = e.shiftKey;
    held.delete(e.code);
  };

  /** Fingers and buttons that are down now. */
  const down = new Map<number, { x: number; y: number }>();
  // Two fingers move the room, and lifting them must not pick a spot.
  let alone = true;
  let lastClick = { at: -Infinity, x: 0, y: 0 };
  const pointerDown = (e: PointerEvent) => {
    if (!down.size) alone = true;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size > 1) alone = false;
  };
  const pointerUp = (e: PointerEvent) => {
    const from = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (!from || !alone || e.button > 0) return;
    if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > CLICK_TRAVEL)
      return;
    const ray = rayAt(e);
    const double =
      e.timeStamp - lastClick.at < DOUBLE_MS &&
      Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) <
        DOUBLE_TRAVEL;
    lastClick = double
      ? { at: -Infinity, x: 0, y: 0 }
      : { at: e.timeStamp, x: e.clientX, y: e.clientY };
    if (double) handlers.onDoubleClick(ray);
    else handlers.onClick(ray);
  };
  const pointerCancel = (e: PointerEvent) => {
    down.delete(e.pointerId);
    alone = false;
  };

  const listeners = new AbortController();
  const { signal } = listeners;
  canvas.addEventListener("keydown", key, { signal });
  canvas.addEventListener("keyup", keyUp, { signal });
  canvas.addEventListener("blur", release, { signal });
  canvas.addEventListener("pointerdown", pointerDown, { signal });
  canvas.addEventListener("pointerup", pointerUp, { signal });
  canvas.addEventListener("pointercancel", pointerCancel, { signal });
  return {
    /** Takes the steps asked for since the last call. */
    take(seconds: number): Steps {
      const now = performance.now();
      for (const { motion, since } of held.values())
        if (now - since > HOLD_MS) add(motion, seconds * STEPS_PER_SECOND);
      const taken = steps;
      steps = { ahead: 0, right: 0, turnRight: 0, turnUp: 0 };
      return taken;
    },
    detach: () => listeners.abort(),
  };
}
