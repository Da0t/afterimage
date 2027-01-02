import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { arrange, spaceOf, turned } from "./framing";
import { attachInput } from "./input";
import { createLabels } from "./labels";
import { LOUNGE, LOUNGE_SPACE, openLounge } from "./lounge";
import type { OpenScene } from "./open-scene";
import { isPointScene, openPoints } from "./points";
import { createQuality, graphicsName } from "./quality";
import { transformed, walk, type Space } from "./space";
import { createSplats } from "./splats";
import type {
  Arrangement,
  Pose,
  SceneEngine,
  SceneListener,
  SceneMarker,
} from "./types";
import { LOADING_SCENE } from "./types";
import { levelingTurn, turnedOver } from "./upright";

/** Also the page color, so the room has no visible frame. */
const DARK = new THREE.Color("#0b0b0c");

const WALK_MS = 900;
const NUDGE_MS = 200;
const BLEND_MS = 450;
const easeInOut = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** One keyboard step, as a share of the room's longest side, and one turn. */
const STEP = 0.035;
const TURN = THREE.MathUtils.degToRad(5);
/** How far the light reaches around a memory, as a share of that side. */
const REACH = 0.18;

const vectors = (view: Pose): [THREE.Vector3, THREE.Vector3] => [
  new THREE.Vector3().fromArray(view.camera),
  new THREE.Vector3().fromArray(view.target),
];

/** A scene on screen, how it stands and where the camera may go. */
type Shown = { scene: OpenScene; arrangement: Arrangement; space: Space };

/**
 * Draws the room inside `root` and keeps the labels in `overlay` on their spots.
 * Throws when the browser has no WebGL. With `hold`, the built-in room is not
 * loaded until showStudy is called.
 */
export function createSceneEngine(
  root: HTMLElement,
  overlay: HTMLElement,
  listener: SceneListener,
  hold = false,
): SceneEngine {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  root.appendChild(canvas);
  canvas.tabIndex = 0;
  canvas.setAttribute(
    "aria-label",
    "Room viewer. Drag to look around, scroll or pinch to move closer, arrow keys to walk, Shift and arrow keys to turn. Double click or double tap a surface to face it.",
  );

  const scene = new THREE.Scene();
  scene.background = DARK;
  const camera = new THREE.PerspectiveCamera(46, 1, 0.05, 100);
  const controls = new OrbitControls(camera, canvas);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  controls.enableDamping = !calm.matches;
  const labels = createLabels(overlay, camera, controls.target);
  const splats = createSplats(renderer, scene);

  let lounge: OpenScene | undefined;
  let file: Shown | undefined;
  const space = () => file?.space ?? LOUNGE_SPACE;

  // Moving the view

  let journey:
    | {
        started: number;
        lasts: number;
        from: [THREE.Vector3, THREE.Vector3];
        to: [THREE.Vector3, THREE.Vector3];
      }
    | undefined;
  /** Keyboard steps still to be taken. They are spread over a few frames. */
  const pending = { ahead: 0, right: 0, turnRight: 0, turnUp: 0 };
  const stopWalking = () => {
    journey = undefined;
  };
  const halt = () => {
    stopWalking();
    pending.ahead = pending.right = pending.turnRight = pending.turnUp = 0;
  };
  const goTo = (view: Pose, jump = false, lasts = WALK_MS) => {
    const to = vectors(view);
    halt();
    if (jump || calm.matches) {
      camera.position.copy(to[0]);
      controls.target.copy(to[1]);
      controls.update();
    } else
      journey = {
        started: performance.now(),
        lasts,
        from: [camera.position.clone(), controls.target.clone()],
        to,
      };
  };
  /** Where the view is, or will be when it stops moving. */
  const settledView = (): Pose => {
    const [from, at] = journey?.to ?? [camera.position, controls.target];
    return { camera: from.toArray(), target: at.toArray() };
  };
  /** Turns toward a spot without moving. */
  const lookAt = (spot: THREE.Vector3) =>
    goTo({ camera: settledView().camera, target: spot.toArray() });

  /** A narrow screen steps back until the furniture fits. */
  const stepBack = () => Math.max(1, Math.min(1.7, 1.15 / camera.aspect));
  const scaledView = (view: Pose, by: number): Pose => {
    const [from, target] = vectors(view);
    from.sub(target).multiplyScalar(by).add(target);
    return { camera: from.toArray(), target: view.target };
  };
  const startView = () => {
    const { startView } = file?.arrangement ?? LOUNGE;
    const view = scaledView(startView, stepBack());
    const [from] = vectors(view);
    // Stepping back stops at the walls, but never moves the chosen view itself.
    if (stepBack() > 1) space().bounds.clampPoint(from, from);
    return { camera: from.toArray(), target: view.target };
  };
  const reset = (jump = false) => goTo(startView(), jump);
  controls.addEventListener("start", halt);

  /** Keeps the camera inside the room, whatever moved it. */
  const stayInside = () => {
    const { bounds, size } = space();
    if (!journey) bounds.clampPoint(camera.position, camera.position);
    // Two fingers can drag the middle of the view along. It may not get lost.
    const away = bounds.distanceToPoint(controls.target);
    if (away > size)
      bounds
        .clampPoint(controls.target, controls.target)
        .addScaledVector(
          camera.position.clone().sub(controls.target).normalize(),
          0.01,
        );
  };
  /** Saved views were good once, so the room is widened to hold them. */
  const allow = (view: Pose) => {
    const [from] = vectors(view);
    if (!space().bounds.containsPoint(from)) space().bounds.expandByPoint(from);
  };

  const takeSteps = (seconds: number) => {
    const asked = input.take(seconds);
    pending.ahead += asked.ahead;
    pending.right += asked.right;
    pending.turnRight += asked.turnRight;
    pending.turnUp += asked.turnUp;
    const share = calm.matches ? 1 : 1 - Math.exp(-seconds * 14);
    const part = (key: keyof typeof pending) => {
      const all = pending[key];
      const now = Math.abs(all) < 0.01 ? all : all * share;
      pending[key] -= now;
      return now;
    };
    const { bounds, size } = space();
    const ahead = part("ahead") * size * STEP,
      right = part("right") * size * STEP;
    if (ahead || right)
      walk(camera.position, controls.target, ahead, right, bounds);
    const turnRight = part("turnRight") * TURN,
      turnUp = part("turnUp") * TURN;
    if (!turnRight && !turnUp) return;
    // The head turns, so the middle of the view swings around the camera.
    const facing = new THREE.Spherical().setFromVector3(
      camera.position.clone().sub(controls.target),
    );
    facing.theta = THREE.MathUtils.clamp(
      facing.theta - turnRight,
      controls.minAzimuthAngle,
      controls.maxAzimuthAngle,
    );
    facing.phi = THREE.MathUtils.clamp(
      facing.phi + turnUp,
      controls.minPolarAngle,
      controls.maxPolarAngle,
    );
    controls.target.setFromSpherical(facing).negate().add(camera.position);
  };

  // Drawing. A still view is not drawn again. Two frames, because splats change
  // one late.
  let framesLeft = 2;
  const redraw = () => {
    framesLeft = 2;
  };
  const graphics = graphicsName(renderer);
  const quality = createQuality(graphics, ({ reach }) => {
    splats.setReach(reach);
    resize();
  });
  const resize = () => {
    const w = root.clientWidth,
      h = root.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.current.pixels));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h ? 58 : 46;
    // Words stand along the bottom left, so the view centers above them.
    const [x, y] = w < h ? [0, 0.17] : [0.09, 0.09];
    camera.setViewOffset(w, h, -w * x, h * y, w, h);
    labels.markStale();
    redraw();
  };

  /** How close and how far the view may be from the spot in its middle. */
  const limitViews = () => {
    const { size } = space();
    camera.near = file ? size * 0.004 : 0.05;
    camera.far = Math.max(100, size * 12);
    camera.updateProjectionMatrix();
    controls.minDistance = size * 0.06;
    controls.maxDistance = size * (file ? 2.2 : 1.4);
    // The lounge has no ceiling and no fourth wall to look at.
    controls.minPolarAngle = file ? 0.1 : 0.7;
    controls.maxPolarAngle = file ? Math.PI - 0.1 : 1.62;
    controls.minAzimuthAngle = file ? -Infinity : -1.25;
    controls.maxAzimuthAngle = file ? Infinity : 1.25;
    // A room from one photo: stay near where the photo was taken.
    const start = file?.arrangement.startView;
    if (start?.orbit) {
      const [from, at] = vectors(start);
      const offset = from.sub(at),
        distance = offset.length();
      const azimuth = Math.atan2(offset.x, offset.z),
        polar = Math.acos(offset.y / distance);
      controls.minAzimuthAngle = azimuth - start.orbit;
      controls.maxAzimuthAngle = azimuth + start.orbit;
      controls.minPolarAngle = Math.max(0.05, polar - start.orbit * 0.6);
      controls.maxPolarAngle = Math.min(
        Math.PI - 0.05,
        polar + start.orbit * 0.6,
      );
      controls.minDistance = distance * 0.35;
      controls.maxDistance = distance * 1.8;
    }
  };

  // Scenes

  let disposed = false;
  let lost = false;
  // Only the latest request may change the scene. Slower, older ones are dropped.
  let latest = 0;
  let loungeAsked = false;
  /** Since when a scene is awaited, until it is first drawn. */
  let awaited:
    { since: number; lounge: boolean; rendered: boolean } | undefined;
  let loadMs: number | null = null;

  /** The last picture of the scene before, over the one that is being drawn. */
  let veil: HTMLCanvasElement | undefined;
  const coverUp = () => {
    // The scene before never got drawn, so the older picture still stands.
    if (veil && awaited) return;
    veil?.remove();
    veil = undefined;
    if (calm.matches) return;
    // A drawn picture can only be read right after drawing it.
    renderer.render(scene, camera);
    const still = document.createElement("canvas");
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext("2d")?.drawImage(canvas, 0, 0);
    still.setAttribute("aria-hidden", "true");
    still.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;pointer-events:none";
    root.appendChild(still);
    veil = still;
  };
  const uncover = () => {
    const still = veil;
    if (!still) return;
    veil = undefined;
    const fade = still.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: BLEND_MS,
      easing: "ease-in-out",
      fill: "forwards",
    });
    fade.onfinish = () => still.remove();
  };

  const closeFile = () => {
    if (!file) return;
    scene.remove(file.scene.object);
    file.scene.dispose();
    file = undefined;
  };
  const stand = (next: Arrangement) => {
    if (!file) return;
    file.arrangement = next;
    file.space = spaceOf(file.scene.cloud, next);
    file.scene.place(
      new THREE.Matrix4().fromArray(next.transform),
      file.space.size,
    );
    limitViews();
    light();
    redraw();
  };

  async function loadLounge() {
    loungeAsked = true;
    listener.onRoom("loading");
    const since = performance.now();
    try {
      const next = await openLounge(splats);
      if (!next) return;
      if (disposed) return next.dispose();
      next.place(
        new THREE.Matrix4().fromArray(LOUNGE.transform),
        LOUNGE_SPACE.size,
      );
      lounge = next;
      lounge.object.visible = !file;
      scene.add(lounge.object);
      light();
      if (!file) {
        awaited = { since, lounge: true, rendered: false };
        canvas.dataset.scene = "loading";
      } else listener.onRoom("ready");
      redraw();
    } catch {
      loungeAsked = false;
      if (!disposed) listener.onRoom("failed");
    }
  }

  // Memories and spots

  let spots: SceneMarker[] = [];
  let selected = "";
  /** The place of the chosen memory stays lit while the rest of the room dims. */
  const light = () => {
    const at = spots.find(({ id }) => id === selected)?.position ?? null;
    (file?.scene ?? lounge)?.light(at, space().size * REACH);
  };

  let placing = false;
  let leveling = false;
  const showCursor = () => {
    canvas.style.cursor = placing || leveling ? "crosshair" : "";
  };
  const surfaceAt = (ray: THREE.Raycaster) =>
    (file?.scene ?? lounge)?.surfaceAt(ray, space().size) ?? null;
  const aimAt = (ray: THREE.Raycaster) => {
    const spot = surfaceAt(ray);
    if (spot) lookAt(spot);
    // Scans have holes. In one, the spot keeps its distance and can be moved.
    else if (placing)
      lookAt(
        ray.ray.at(
          camera.position.distanceTo(controls.target),
          new THREE.Vector3(),
        ),
      );
  };
  const levelAt = (ray: THREE.Raycaster) => {
    if (!file) return;
    const { scene: open, arrangement, space: around } = file;
    const spot = surfaceAt(ray);
    const turn =
      spot &&
      levelingTurn(
        transformed(
          open.cloud,
          new THREE.Matrix4().fromArray(arrangement.transform),
        ),
        spot,
        camera.position,
        around.size * 0.12,
      );
    if (!turn) {
      listener.onLeveled(
        "There is no flat surface there. Try a clearer part of the floor.",
      );
      return;
    }
    leveling = false;
    showCursor();
    rearrange(turned(open.cloud, arrangement, turn));
    listener.onLeveled("");
  };
  const rearrange = (next: Arrangement) => {
    stand(next);
    reset(true);
    listener.onArrange(next);
  };

  const input = attachInput(canvas, camera, {
    onReset: () => reset(),
    onMove: stopWalking,
    onClick: (ray) => {
      if (leveling) levelAt(ray);
      else if (placing) aimAt(ray);
    },
    onDoubleClick: (ray) => {
      if (!leveling) aimAt(ray);
    },
    onEnter() {
      const ray = new THREE.Raycaster(
        camera.position,
        controls.target.clone().sub(camera.position).normalize(),
      );
      if (leveling) levelAt(ray);
      else if (placing) aimAt(ray);
    },
  });

  const onLost = (e: Event) => {
    e.preventDefault();
    if (disposed) return;
    lost = true;
    listener.onLost();
  };
  canvas.addEventListener("webglcontextlost", onLost);

  const observer = new ResizeObserver(resize);
  observer.observe(root);
  splats.setReach(quality.current.reach);
  resize();
  limitViews();
  reset(true);
  if (!hold) void loadLounge();

  // The loop

  const drawn = new THREE.Matrix4();
  let lastFrame = performance.now();
  let drewBefore = false;
  /** Times between drawn frames, for the readout. */
  let paces: number[] = [];
  renderer.setAnimationLoop(() => {
    if (lost) return;
    const now = performance.now();
    const passed = now - lastFrame;
    lastFrame = now;
    if (journey) {
      const t = Math.min(1, (now - journey.started) / journey.lasts);
      camera.position.lerpVectors(journey.from[0], journey.to[0], easeInOut(t));
      controls.target.lerpVectors(journey.from[1], journey.to[1], easeInOut(t));
      if (t === 1) journey = undefined;
    }
    takeSteps(Math.min(0.1, passed / 1000));
    controls.update();
    stayInside();
    camera.lookAt(controls.target);
    camera.updateMatrixWorld();
    labels.update();
    if ((file?.scene ?? lounge)?.update(calm.matches)) redraw();
    if (!drawn.equals(camera.matrixWorldInverse)) redraw();
    if (splats.waiting()) redraw();
    if (
      awaited?.rendered &&
      (file?.scene.mode === "points" ? !framesLeft : splats.settled())
    ) {
      loadMs = now - awaited.since;
      if (awaited.lounge) listener.onRoom("ready");
      else if (file) listener.onStatus(file.scene.status);
      canvas.dataset.scene = "ready";
      uncover();
      awaited = undefined;
    }
    if (!framesLeft) {
      drewBefore = false;
      return;
    }
    framesLeft--;
    // Loading makes any device stumble, and says nothing about its speed.
    if (drewBefore && !awaited && loadMs !== null && passed < 2000) {
      quality.drawn(passed);
      paces = [...paces.slice(-89), passed];
    }
    drewBefore = true;
    drawn.copy(camera.matrixWorldInverse);
    renderer.render(scene, camera);
    if (awaited) awaited.rendered = true;
  });

  return {
    reset: () => reset(),
    focus(view) {
      allow(view);
      goTo(view);
    },
    retryRoom: () => void loadLounge(),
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
      showCursor();
    },
    moveSpot(steps) {
      const [from, at] = vectors(settledView());
      const away = at.clone().sub(from);
      const distance = THREE.MathUtils.clamp(
        away.length() + steps * space().size * 0.02,
        controls.minDistance,
        controls.maxDistance,
      );
      at.copy(from).addScaledVector(away.normalize(), distance);
      goTo({ camera: from.toArray(), target: at.toArray() }, false, NUDGE_MS);
    },
    showStudy() {
      latest++;
      // The splats of the room stay drawn until the lounge's are sorted, so a
      // picture of the room stands until the lounge is drawn, then fades.
      const leaving = !!file && !!lounge;
      if (leaving) coverUp();
      else uncover();
      closeFile();
      if (leaving) {
        awaited = { since: performance.now(), lounge: true, rendered: false };
        canvas.dataset.scene = "loading";
      }
      leveling = false;
      showCursor();
      if (lounge) lounge.object.visible = true;
      quality.restart();
      limitViews();
      light();
      listener.onMode("study");
      listener.onStatus("No scene file selected");
      listener.onError("");
      listener.onPhoto("");
      reset(true);
      redraw();
      if (!loungeAsked) void loadLounge();
    },
    capture: () => {
      // A spot picked a moment ago counts, even if the view is still turning.
      const view = settledView();
      return { ...view, position: view.target };
    },
    arrangement: () => file?.arrangement ?? null,
    setStartView(view) {
      if (!file) return;
      const orbit = file.arrangement.startView.orbit;
      const chosen = view ?? scaledView(settledView(), 1 / stepBack());
      // A new starting view keeps the turning limit of a room from one photo.
      const startView = orbit && !chosen.orbit ? { ...chosen, orbit } : chosen;
      stand({ ...file.arrangement, startView });
      if (view) reset(true);
      listener.onArrange(file.arrangement);
    },
    setArrangement: (next) => {
      if (file) rearrange(next);
    },
    lean(sideways, upwards) {
      const start = file?.arrangement.startView;
      if (!start?.orbit) return false;
      // From where the room opened on this screen, gently, like a window.
      const [from, at] = vectors(startView());
      const clamp = (n: number) => Math.max(-1, Math.min(1, n));
      const offset = new THREE.Spherical().setFromVector3(from.sub(at));
      // Looking right swings the camera left around the spot it looks at.
      offset.theta -= clamp(sideways) * start.orbit * 0.35;
      offset.phi += clamp(upwards) * start.orbit * 0.2;
      const place = new THREE.Vector3().setFromSpherical(offset).add(at);
      goTo({ camera: place.toArray(), target: at.toArray() }, true);
      return true;
    },
    turnOver() {
      if (file)
        rearrange(turned(file.scene.cloud, file.arrangement, turnedOver));
    },
    setLeveling(next) {
      leveling = next && !!file;
      showCursor();
    },
    async open(chosen, options = {}) {
      const ticket = ++latest;
      const since = performance.now();
      listener.onError("");
      listener.onStatus(LOADING_SCENE);
      try {
        const next = isPointScene(chosen)
          ? await openPoints(chosen)
          : await splats.open(await chosen.arrayBuffer(), chosen.name);
        if (!next) return false;
        if (disposed || ticket !== latest) {
          next.dispose();
          return false;
        }
        const arrangement = arrange(next.cloud, {
          startView: options.arrangement?.startView ?? next.startView,
          transform: options.arrangement?.transform,
        });
        if (options.blend) coverUp();
        else uncover();
        closeFile();
        file = {
          scene: next,
          arrangement,
          space: spaceOf(next.cloud, arrangement),
        };
        scene.add(next.object);
        if (lounge) lounge.object.visible = false;
        leveling = false;
        showCursor();
        quality.restart();
        stand(arrangement);
        loadMs = null;
        paces = [];
        awaited = { since, lounge: false, rendered: false };
        canvas.dataset.scene = "loading";
        listener.onPhoto("");
        listener.onMode(options.saved ? "saved" : next.mode);
        // Success is reported only after this scene has actually been drawn.
        reset(true);
        return true;
      } catch {
        if (disposed || ticket !== latest) return false;
        if (options.photo) {
          // Never leave another place or year on screen in its stead.
          closeFile();
          if (lounge) lounge.object.visible = false;
          limitViews();
          redraw();
          listener.onMode(options.saved ? "saved" : "local");
          listener.onPhoto(options.photo);
          listener.onStatus(
            "The 3D scene could not open. This is a photo of it.",
          );
        } else listener.onStatus("Scene load failed; previous view preserved.");
        listener.onError(
          "Could not decode this scene. Choose a valid SPZ or room JSON file.",
        );
        return false;
      }
    },
    stats: () => ({
      loadMs,
      framesPerSecond:
        paces.length < 6
          ? null
          : (1000 * paces.length) / paces.reduce((sum, ms) => sum + ms, 0),
      qualityStep: quality.step,
      pixelRatio: renderer.getPixelRatio(),
      count: (file?.scene ?? lounge)?.count ?? 0,
      graphics,
    }),
    dispose() {
      disposed = true;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      canvas.removeEventListener("webglcontextlost", onLost);
      input.detach();
      labels.dispose();
      controls.dispose();
      veil?.remove();
      closeFile();
      lounge?.dispose();
      splats.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}
