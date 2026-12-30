"use client";
import CaptureReview from "./capture-review";
import Image from "next/image";
import MemoryBoundary from "./memory-boundary";
import Memories, { type Viewpoint, type MemoryMarker } from "./memories";
import { BackendEnabled } from "./providers";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { pointSceneSchema } from "@/lib/point-scene";
import { clampPosition, validateScene } from "@/lib/viewer";

type Actions = {
  markers: (items: MemoryMarker[]) => void;
  study: () => void;
  capture: () => Viewpoint | null;
  focus: (view: Viewpoint) => void;
  reset: () => void;
  load: (file: File) => Promise<void>;
};
export default function Viewer() {
  const backendEnabled = useContext(BackendEnabled);
  const host = useRef<HTMLDivElement>(null),
    actions = useRef<Actions | null>(null);
  const markerItems = useRef<MemoryMarker[]>([]);
  const onMarkers = useCallback((items: MemoryMarker[]) => {
    markerItems.current = items;
    actions.current?.markers(items);
  }, []);
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([]);
  useEffect(
    () => () => {
      for (const photo of photos) URL.revokeObjectURL(photo.url);
    },
    [photos],
  );
  const [selectedId, setSelectedId] = useState("");
  const [status, setStatus] = useState("No scene file selected");
  const [error, setError] = useState("");
  const [mode, setMode] = useState("study");
  useEffect(() => {
    const root = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      queueMicrotask(() =>
        setError(
          "WebGL is unavailable. Try a browser with hardware acceleration enabled.",
        ),
      );
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    root.appendChild(renderer.domElement);
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute(
      "aria-label",
      "Room viewer. Drag to orbit, scroll to zoom, arrow keys to move. Double click a surface to focus.",
    );
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#131617");
    scene.fog = new THREE.FogExp2("#131617", 0.055);
    const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    controls.maxDistance = 15;
    controls.minDistance = 0.3;
    const reset = () => {
      camera.position.set(5, 3.2, 6);
      controls.target.set(0, 1, 0);
      controls.update();
    };
    reset();
    const study = new THREE.Group();
    scene.add(study);
    const geometry = new THREE.BufferGeometry(),
      positions: number[] = [],
      colors: number[] = [];
    // Deterministic architectural point study, never presented as recovered geometry.
    for (let i = 0; i < 14000; i++) {
      const a = ((i * 16807) % 2147483647) / 2147483647;
      const x = ((i * 73) % 997) / 997;
      const y = ((i * 131) % 991) / 991;
      let px = (x - 0.5) * 7,
        py = 0,
        pz = (y - 0.5) * 6;
      if (i % 3 === 0) {
        py = y * 3;
        pz = -3;
      } else if (i % 3 === 1) {
        px = -3.5;
        py = y * 3;
        pz = (x - 0.5) * 6;
      }
      positions.push(px, py, pz);
      colors.push(0.35 + a * 0.25, 0.31 + a * 0.2, 0.25 + a * 0.17);
    }
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
      size: 0.025,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
    });
    study.add(new THREE.Points(geometry, material));
    const markerGroup = new THREE.Group();
    study.add(markerGroup);
    const markerGeometry = new THREE.SphereGeometry(0.075, 12, 8);
    const markerMaterial = new THREE.MeshBasicMaterial({ color: 0xd4dece });
    const setMarkers = (items: MemoryMarker[]) => {
      markerGroup.clear();
      for (const item of items) {
        const mesh = new THREE.Mesh(markerGeometry, markerMaterial);
        mesh.position.fromArray(item.position);
        mesh.userData.view = item;
        markerGroup.add(mesh);
      }
    };
    setMarkers(markerItems.current);
    let pointScene: THREE.Points | undefined;
    const removePoints = () => {
      if (pointScene) {
        scene.remove(pointScene);
        pointScene.geometry.dispose();
        (pointScene.material as THREE.Material).dispose();
        pointScene = undefined;
      }
    };
    let splat: import("@sparkjsdev/spark").SplatMesh | undefined;
    let spark: import("@sparkjsdev/spark").SparkRenderer | undefined;
    let disposed = false;
    let serial = 0;
    actions.current = {
      reset,
      markers: setMarkers,
      study: () => {
        removePoints();
        serial++;
        if (splat) {
          scene.remove(splat);
          splat.dispose();
          splat = undefined;
        }
        study.visible = true;
        setMode("study");
        setStatus("No scene file selected");
        setError("");
        reset();
      },
      capture: () =>
        study.visible
          ? {
              position: controls.target.toArray(),
              camera: camera.position.toArray(),
              target: controls.target.toArray(),
            }
          : null,
      focus: (view) => {
        camera.position.fromArray(view.camera);
        controls.target.fromArray(view.target);
        controls.update();
      },
      load: async (file) => {
        const ticket = ++serial;
        setError("");
        setStatus("Loading local scene…");
        try {
          if (file.name.toLowerCase().endsWith(".room.json")) {
            const parsed = pointSceneSchema.parse(
              JSON.parse(await file.text()),
            );
            if (disposed || ticket !== serial) return;
            const vertices: number[] = [],
              colors: number[] = [];
            for (const [x, y, z, r, g, b] of parsed.points) {
              vertices.push(x, y, z);
              const color = new THREE.Color().setRGB(
                r / 255,
                g / 255,
                b / 255,
                THREE.SRGBColorSpace,
              );
              colors.push(color.r, color.g, color.b);
            }
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute(
              "position",
              new THREE.Float32BufferAttribute(vertices, 3),
            );
            geometry.setAttribute(
              "color",
              new THREE.Float32BufferAttribute(colors, 3),
            );
            const next = new THREE.Points(
              geometry,
              new THREE.PointsMaterial({ size: 0.035, vertexColors: true }),
            );
            removePoints();
            if (splat) {
              scene.remove(splat);
              splat.dispose();
              splat = undefined;
            }
            pointScene = next;
            scene.add(next);
            study.visible = false;
            setMode("points");
            setStatus(
              `${parsed.registeredImages} of ${parsed.inputImages} photos registered. Sparse point reconstruction.`,
            );
            setError("");
            reset();
            return;
          }
          const { SplatMesh, SparkRenderer } =
            await import("@sparkjsdev/spark");
          if (disposed) return;
          if (!spark) {
            spark = new SparkRenderer({ renderer });
            scene.add(spark);
          }
          const next = new SplatMesh({
            fileBytes: new Uint8Array(await file.arrayBuffer()),
            fileName: file.name,
          });
          await next.initialized;
          if (disposed || ticket !== serial) {
            next.dispose();
            return;
          }
          if (splat) {
            scene.remove(splat);
            splat.dispose();
          }
          removePoints();
          splat = next;
          scene.add(next);
          study.visible = false;
          setMode("local");
          setStatus("Scene opened on this device");
          reset();
        } catch {
          if (!disposed && ticket === serial) {
            setError(
              "Could not decode this scene. Choose a valid SPZ or room JSON file.",
            );
            setStatus("Scene load failed; previous view preserved.");
          }
        }
      },
    };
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
    const key = (e: KeyboardEvent) => {
      const delta: Record<string, [number, number]> = {
        ArrowUp: [0, -0.18],
        ArrowDown: [0, 0.18],
        ArrowLeft: [-0.18, 0],
        ArrowRight: [0.18, 0],
      };
      if (e.key === "Home") {
        reset();
        return;
      }
      if (!delta[e.key]) return;
      e.preventDefault();
      const [x, z] = delta[e.key];
      camera.position.x = clampPosition(camera.position.x + x);
      camera.position.z = clampPosition(camera.position.z + z);
      controls.target.x = clampPosition(controls.target.x + x);
      controls.target.z = clampPosition(controls.target.z + z);
    };
    let downX = 0,
      downY = 0;
    const down = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const selectMarker = (e: PointerEvent) => {
      if (
        !study.visible ||
        Math.hypot(e.clientX - downX, e.clientY - downY) > 5
      )
        return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      const hit = ray.intersectObjects(markerGroup.children)[0];
      if (hit) {
        const view = hit.object.userData.view as MemoryMarker;
        setSelectedId(view.id);
        camera.position.fromArray(view.camera);
        controls.target.fromArray(view.target);
        controls.update();
      }
    };
    renderer.domElement.addEventListener("pointerdown", down);
    renderer.domElement.addEventListener("pointerup", selectMarker);
    const focus = (e: MouseEvent) => {
      if (!study.visible) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      const hit = new THREE.Vector3();
      if (
        ray.ray.intersectPlane(
          new THREE.Plane(new THREE.Vector3(0, 1, 0), 0),
          hit,
        ) &&
        hit.length() < 12
      )
        controls.target.copy(hit);
    };
    renderer.domElement.addEventListener("keydown", key);
    renderer.domElement.addEventListener("dblclick", focus);
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
    });
    return () => {
      disposed = true;
      serial++;
      actions.current = null;
      observer.disconnect();
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener("keydown", key);
      renderer.domElement.removeEventListener("dblclick", focus);
      controls.dispose();
      removePoints();
      splat?.dispose();
      spark?.dispose();
      markerGeometry.dispose();
      markerMaterial.dispose();
      renderer.domElement.removeEventListener("pointerdown", down);
      renderer.domElement.removeEventListener("pointerup", selectMarker);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  return (
    <main>
      <div className="viewport" ref={host} />
      <header>
        <div className="brand">Afterimage</div>
        <div className="place">
          Room study
          <span>
            {mode === "study"
              ? "Synthetic room"
              : mode === "points"
                ? "Sparse photo reconstruction"
                : "Local scene"}
          </span>
        </div>
        <span className="header-spacer" />
        <a className="setup-link" href="/connections">
          Connections
        </a>
        <button onClick={() => actions.current?.reset()}>Reset view</button>
      </header>
      <details className="tools">
        <summary>Open a scene</summary>
        <div className="tool-content">
          <label className="upload">
            Choose a scene file
            <input
              type="file"
              accept=".spz,.room.json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const problem = validateScene(file);
                if (problem) setError(problem);
                else void actions.current?.load(file);
                e.target.value = "";
              }}
            />
          </label>
          {mode !== "study" && (
            <button onClick={() => actions.current?.study()}>
              Return to room study
            </button>
          )}
          <p>SPZ splats and local reconstruction files (.room.json).</p>
          <p>No uploads. Your file stays in this browser.</p>
          <label className="upload">
            Reference photos
            <input
              type="file"
              accept="image/jpeg,image/png"
              multiple
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (
                  files.length > 3 ||
                  files.some(
                    (f) =>
                      !["image/jpeg", "image/png"].includes(f.type) ||
                      f.size > 10 * 1024 * 1024,
                  )
                ) {
                  setError(
                    "Choose up to 3 JPG or PNG photos, each under 10 MB.",
                  );
                  return;
                }
                setPhotos(
                  files.map((file) => ({
                    url: URL.createObjectURL(file),
                    name: file.name,
                  })),
                );
                setError("");
              }}
            />
          </label>
          {photos.length > 0 && (
            <div className="reference-photos">
              <p>Local references only. These do not change the room.</p>
              {photos.map((photo) => (
                <figure key={photo.url}>
                  <Image
                    unoptimized
                    src={photo.url}
                    alt={photo.name}
                    width={240}
                    height={160}
                  />
                  <figcaption>{photo.name}</figcaption>
                </figure>
              ))}
              <button onClick={() => setPhotos([])}>
                Clear reference photos
              </button>
            </div>
          )}
          <CaptureReview />
          <details className="capture-guide">
            <summary>How to capture a room</summary>
            <div>
              <p>Choose one room you have permission to photograph.</p>
              <ol>
                <li>
                  Take 8 to 16 overlapping photos from different positions.
                </li>
                <li>Keep furniture and lighting consistent during capture.</li>
                <li>
                  Include shared details in neighboring views so they can be
                  matched.
                </li>
                <li>Keep photos from different years in separate groups.</li>
                <li>Keep the original files and note an approximate date.</li>
              </ol>
              <p>
                Photos are not reconstructed in this prototype. Generation is
                disabled under the zero-spending rule.
              </p>
            </div>
          </details>
          <p role="status">{status}</p>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
        </div>
      </details>
      {backendEnabled && (
        <MemoryBoundary>
          <Memories
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMarkers={onMarkers}
            local={mode !== "study"}
            capture={() => actions.current?.capture() ?? null}
            focus={(view) => actions.current?.focus(view)}
          />
        </MemoryBoundary>
      )}
      <footer>
        <div className="scene-caption">
          <span>{mode === "study" ? "Room study" : "Local scene"}</span>
          <p>
            {mode === "study"
              ? "Synthetic geometry, not a reconstruction."
              : mode === "points"
                ? "Measured photo points. No inferred surfaces."
                : "Opened locally. No media uploaded."}
          </p>
        </div>
        <details className="navigation-help">
          <summary>Navigation</summary>
          <div>
            <p>Drag to look around. Scroll to zoom.</p>
            <p>Focus the room to use arrow keys. Press Home to reset.</p>
            <p>
              {mode === "study"
                ? "Double click the floor to choose a spot."
                : "Picking and saved memories are unavailable for local files."}
            </p>
          </div>
        </details>
      </footer>
    </main>
  );
}
