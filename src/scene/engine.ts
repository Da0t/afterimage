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
import { createStudy } from "./study";
import type { SceneEngine, SceneListener, Viewpoint } from "./types";

/** Where a visit starts: standing in the near corner, looking across the room. */
const START: Pick<Viewpoint, "camera" | "target"> = {
  camera: [3.15, 1.62, 2.7],
  target: [-0.75, 0.98, -0.85],
};
/** Opened files have no known size, so they are seen from further back. */
const FILE_START: typeof START = { camera: [5, 3.2, 6], target: [0, 1, 0] };

/** The page color, so the model stands on the page when seen from outside. */
const PAGE = new THREE.Color("#fafafa");
/** Parts of a scan nobody photographed stay dark. */
const UNSEEN = new THREE.Color("#171c1a");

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

  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // Nothing in the model room moves, so its shadows are drawn once.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  scene.background = PAGE;
  const fog = new THREE.FogExp2(UNSEEN, 0.055);
  const camera = new THREE.PerspectiveCamera(50, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  controls.enableDamping = !calm.matches;
  controls.maxDistance = 15;
  controls.minDistance = 0.3;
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
  const reset = (jump = false) => goTo(local ? FILE_START : START, jump);
  controls.addEventListener("start", stopWalking);

  const study = createStudy();
  scene.add(study.group);
  const splats = createSplatDecoder(renderer, scene);
  const closeLocal = () => {
    if (!local) return;
    scene.remove(local.object);
    local.dispose();
    local = undefined;
  };

  let disposed = false;
  // Only the latest request may change the scene. Slower, older ones are dropped.
  let latest = 0;

  let redraw = true;
  const resize = () => {
    const w = root.clientWidth,
      h = root.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // A wide, short picture would otherwise stretch the furniture at its edges.
    const across = THREE.MathUtils.degToRad(80);
    camera.fov = Math.min(
      62,
      THREE.MathUtils.radToDeg(
        2 * Math.atan(Math.tan(across / 2) / camera.aspect),
      ),
    );
    labels.markStale();
    redraw = true;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();

  let placing = false;
  const aimAt = (ray: THREE.Raycaster) => {
    if (local) return;
    const spot = study.surfaceAt(ray);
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
  reset(true);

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
    // The model room is still, so it is drawn only when the view changes.
    // Opened splats keep sorting themselves, so files are always drawn.
    if (!local && !redraw && drawn.equals(camera.matrixWorldInverse)) return;
    redraw = false;
    drawn.copy(camera.matrixWorldInverse);
    renderer.render(scene, camera);
  });

  return {
    reset: () => reset(),
    focus: (view) => goTo(view),
    setMarkers: labels.setMarkers,
    select: labels.select,
    setPlacing(next) {
      placing = next;
      canvas.style.cursor = next ? "crosshair" : "";
    },
    showStudy() {
      latest++;
      closeLocal();
      study.group.visible = true;
      scene.background = PAGE;
      scene.fog = null;
      redraw = true;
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
        study.group.visible = false;
        listener.onMode(next.mode);
        listener.onStatus(next.status);
        scene.background = UNSEEN;
        scene.fog = fog;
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
      splats.dispose();
      study.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
