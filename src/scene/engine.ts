import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { attachInput } from "./input";
import {
  createSplatDecoder,
  decodePointScene,
  isPointScene,
  type LocalScene,
} from "./local-scene";
import { createStudy } from "./study";
import type { SceneEngine, SceneListener, Viewpoint } from "./types";

/** Draws the room inside `root`. Throws when the browser has no WebGL. */
export function createSceneEngine(
  root: HTMLElement,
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
  scene.background = new THREE.Color("#0a0a0a");
  scene.fog = new THREE.FogExp2("#0a0a0a", 0.055);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !matchMedia("(prefers-reduced-motion: reduce)")
    .matches;
  controls.maxDistance = 15;
  controls.minDistance = 0.3;
  const reset = () => {
    camera.position.set(5, 3.2, 6);
    controls.target.set(0, 1, 0);
    controls.update();
  };
  const focus = (view: Viewpoint) => {
    camera.position.fromArray(view.camera);
    controls.target.fromArray(view.target);
    controls.update();
  };
  reset();

  const study = createStudy();
  scene.add(study.group);
  const splats = createSplatDecoder(renderer, scene);
  let local: LocalScene | undefined;
  const closeLocal = () => {
    if (!local) return;
    scene.remove(local.object);
    local.dispose();
    local = undefined;
  };

  let disposed = false;
  // Only the latest request may change the scene. Slower, older ones are dropped.
  let latest = 0;

  const resize = () => {
    const w = root.clientWidth,
      h = root.clientHeight;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(root);
  resize();

  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const detachInput = attachInput(canvas, camera, controls, {
    onReset: reset,
    onClick: (ray) => {
      if (local) return;
      const marker = study.markerAt(ray);
      if (!marker) return;
      listener.onSelectMarker(marker.id);
      focus(marker);
    },
    onDoubleClick: (ray) => {
      if (local) return;
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(floor, hit) && hit.length() < 12)
        controls.target.copy(hit);
    },
  });

  renderer.setAnimationLoop(() => {
    controls.update();
    renderer.render(scene, camera);
  });

  return {
    reset,
    focus,
    setMarkers: study.setMarkers,
    select: study.select,
    showStudy() {
      latest++;
      closeLocal();
      study.group.visible = true;
      listener.onMode("study");
      listener.onStatus("No scene file selected");
      listener.onError("");
      reset();
    },
    capture: () =>
      local
        ? null
        : {
            position: controls.target.toArray(),
            camera: camera.position.toArray(),
            target: controls.target.toArray(),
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
        reset();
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
      controls.dispose();
      closeLocal();
      splats.dispose();
      study.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
