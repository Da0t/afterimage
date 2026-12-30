import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { attachInput } from "./input";
import { createLabels } from "./labels";
import {
  createSplatDecoder,
  decodePointScene,
  isPointScene,
  type LocalScene,
} from "./local-scene";
import { openRoomScan, type RoomScan } from "./room-scan";
import type {
  SceneEngine,
  SceneListener,
  SceneMarker,
  Viewpoint,
} from "./types";

/** Where a visit starts: by the open side of the room, facing the noticeboard. */
const START: Pick<Viewpoint, "camera" | "target"> = {
  camera: [2.15, 1.85, 2.75],
  target: [-0.15, 0.62, -0.75],
};
/** Opened files have no known size, so they are seen from further back. */
const FILE_START: typeof START = { camera: [5, 3.2, 6], target: [0, 1, 0] };

/** Also the page color, so the room has no visible frame. */
const DARK = new THREE.Color("#0b0b0c");

const WALK_MS = 900;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/**
 * Draws the room inside `root` and keeps the labels in `overlay` on their spots.
 * Throws when the browser has no WebGL.
 */
export function createSceneEngine(
  root: HTMLElement,
  overlay: HTMLElement,
  listener: SceneListener,
): SceneEngine {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const canvas = renderer.domElement;
  root.appendChild(canvas);
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Room viewer. Drag to orbit, scroll to zoom, arrow keys to move. Double click a surface to focus.",
  );

  const scene = new THREE.Scene();
  scene.background = DARK;
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  controls.enableDamping = !calm.matches;
  let local: LocalScene | undefined;
  const labels = createLabels(overlay, camera, controls.target);

  let walk:
    | {
        started: number;
        from: [THREE.Vector3, THREE.Vector3];
        to: [THREE.Vector3, THREE.Vector3];
      }
    | undefined;
  const stopWalking = () => {
    walk = undefined;
  };
  const goTo = (view: typeof START, jump = false) => {
    const to: [THREE.Vector3, THREE.Vector3] = [
      new THREE.Vector3().fromArray(view.camera),
      new THREE.Vector3().fromArray(view.target),
    ];
    if (jump || calm.matches) {
      walk = undefined;
      camera.position.copy(to[0]);
      controls.target.copy(to[1]);
      controls.update();
    } else
      walk = {
        started: performance.now(),
        from: [camera.position.clone(), controls.target.clone()],
        to,
      };
  };
  /** Turns toward a spot without moving. */
  const lookAt = (spot: THREE.Vector3) =>
    goTo({ camera: camera.position.toArray(), target: spot.toArray() });
  /** A narrow screen steps back until the furniture fits. */
  const overview = () => {
    const back = Math.max(1, Math.min(1.7, 1.15 / camera.aspect));
    const target = new THREE.Vector3().fromArray(START.target);
    const from = new THREE.Vector3().fromArray(START.camera);
    return {
      camera: from.sub(target).multiplyScalar(back).add(target).toArray(),
      target: START.target,
    };
  };
  const reset = (jump = false) => goTo(local ? FILE_START : overview(), jump);
  controls.addEventListener("start", stopWalking);

  // A still view is not drawn again. Two frames, because splats change one late.
  let framesLeft = 2;
  const redraw = () => {
    framesLeft = 2;
  };
  const splats = createSplatDecoder(renderer, scene);
  let room: RoomScan | undefined;
  // From when the scan is in the scene until it is first drawn.
  let opening = false;
  const closeLocal = () => {
    if (!local) return;
    scene.remove(local.object);
    local.dispose();
    local = undefined;
  };
  /** The scan has no ceiling and no fourth wall, so its views stop short of them. */
  const limitViews = () => {
    const inRoom = !local;
    controls.minDistance = 0.3;
    controls.maxDistance = inRoom ? 7 : 15;
    controls.minPolarAngle = inRoom ? 0.7 : 0;
    controls.maxPolarAngle = inRoom ? 1.62 : Math.PI;
    controls.minAzimuthAngle = inRoom ? -1.25 : -Infinity;
    controls.maxAzimuthAngle = inRoom ? 1.25 : Infinity;
  };

  let disposed = false;
  // Only the latest request may change the scene. Slower, older ones are dropped.
  let latest = 0;

  async function openRoom() {
    listener.onRoom("loading");
    try {
      const next = await openRoomScan(splats);
      if (!next) return;
      if (disposed) return next.dispose();
      room = next;
      room.object.visible = !local;
      scene.add(room.object);
      opening = true;
      redraw();
    } catch {
      if (!disposed) listener.onRoom("failed");
    }
  }

  const resize = () => {
    const w = root.clientWidth,
      h = root.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 58 : 46;
    // Words stand along the bottom left, so the view centers above them.
    const [x, y] = w < h ? [0, 0.17] : [0.09, 0.09];
    camera.setViewOffset(w, h, -w * x, h * y, w, h);
    labels.markStale();
    redraw();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();

  let placing = false;
  const aimAt = (ray: THREE.Raycaster) => {
    if (local) return;
    const spot = room?.surfaceAt(ray);
    if (spot) lookAt(spot);
  };
  const detachInput = attachInput(canvas, camera, controls, {
    onReset: () => reset(),
    onMove: stopWalking,
    onClick: (ray) => {
      if (placing) aimAt(ray);
    },
    onDoubleClick: aimAt,
  });
  limitViews();
  reset(true);
  void openRoom();

  const drawn = new THREE.Matrix4();
  renderer.setAnimationLoop(() => {
    if (walk) {
      const t = Math.min(1, (performance.now() - walk.started) / WALK_MS);
      camera.position.lerpVectors(walk.from[0], walk.to[0], easeInOut(t));
      controls.target.lerpVectors(walk.from[1], walk.to[1], easeInOut(t));
      if (t === 1) walk = undefined;
    }
    controls.update();
    camera.updateMatrixWorld();
    labels.update();
    if (room?.update(calm.matches)) redraw();
    if (!drawn.equals(camera.matrixWorldInverse)) redraw();
    if (splats.waiting()) redraw();
    if (opening && splats.settled()) {
      opening = false;
      listener.onRoom("ready");
    }
    if (!framesLeft) return;
    framesLeft--;
    drawn.copy(camera.matrixWorldInverse);
    renderer.render(scene, camera);
  });

  let spots: SceneMarker[] = [];
  let selected = "";
  /** The place of the chosen memory stays lit while the rest of the room dims. */
  const light = () =>
    room?.light(spots.find(({ id }) => id === selected)?.position ?? null);

  return {
    reset: () => reset(),
    focus: (view) => goTo(view),
    retryRoom: () => void openRoom(),
    setMarkers(markers) {
      spots = markers;
      labels.setMarkers(markers);
      light();
    },
    select(id) {
      selected = id;
      labels.select(id);
      light();
    },
    setPlacing(next) {
      placing = next;
      canvas.style.cursor = next ? "crosshair" : "";
    },
    showStudy() {
      latest++;
      closeLocal();
      if (room) room.object.visible = true;
      limitViews();
      listener.onMode("study");
      listener.onStatus("No scene file selected");
      listener.onError("");
      reset(true);
    },
    capture() {
      if (local) return null;
      // A spot picked a moment ago counts, even if the view is still turning.
      const [from, at] = walk?.to ?? [camera.position, controls.target];
      return {
        position: at.toArray(),
        camera: from.toArray(),
        target: at.toArray(),
      };
    },
    async open(file) {
      const ticket = ++latest;
      listener.onError("");
      listener.onStatus("Loading local scene…");
      try {
        const next = isPointScene(file)
          ? await decodePointScene(file)
          : await splats.decode(file);
        if (!next) return;
        if (disposed || ticket !== latest) {
          next.dispose();
          return;
        }
        closeLocal();
        local = next;
        scene.add(next.object);
        if (room) room.object.visible = false;
        limitViews();
        listener.onMode(next.mode);
        listener.onStatus(next.status);
        reset(true);
      } catch {
        if (disposed || ticket !== latest) return;
        listener.onError(
          "Could not decode this scene. Choose a valid SPZ or room JSON file.",
        );
        listener.onStatus("Scene load failed; previous view preserved.");
      }
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      detachInput();
      labels.dispose();
      controls.dispose();
      closeLocal();
      room?.dispose();
      splats.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
