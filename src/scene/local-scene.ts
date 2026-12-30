import * as THREE from "three";
import type { SparkRenderer } from "@sparkjsdev/spark";
import { pointSceneSchema } from "./point-format";
import type { SceneMode } from "./types";

/** A decoded file, ready to add to the scene. */
export type LocalScene = {
  object: THREE.Object3D;
  mode: Exclude<SceneMode, "study">;
  status: string;
  dispose: () => void;
};

export const isPointScene = (file: File) =>
  file.name.toLowerCase().endsWith(".room.json");

export async function decodePointScene(file: File): Promise<LocalScene> {
  const parsed = pointSceneSchema.parse(JSON.parse(await file.text()));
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
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    size: 0.035,
    vertexColors: true,
  });
  return {
    object: new THREE.Points(geometry, material),
    mode: "points",
    status: `${parsed.registeredImages} of ${parsed.inputImages} photos registered. Sparse point reconstruction.`,
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}

/**
 * Decodes splats with Spark, which loads on first use. Spark needs one renderer
 * object in the scene, so this adds it once and removes it on dispose.
 */
export function createSplatDecoder(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
) {
  let spark: SparkRenderer | undefined;
  let disposed = false;
  /** Resolves to null if the viewer closed while Spark was loading. */
  async function mesh(bytes: ArrayBuffer, name: string) {
    const library = await import("@sparkjsdev/spark");
    if (disposed) return null;
    if (!spark) {
      spark = new library.SparkRenderer({
        renderer,
        // Finer color steps, or the dimmed parts of the room show bands.
        accumExtSplats: true,
      });
      scene.add(spark);
    }
    const splat = new library.SplatMesh({
      fileBytes: new Uint8Array(bytes),
      fileName: name,
    });
    await splat.initialized;
    return { splat, library };
  }
  return {
    mesh,
    /** True when Spark needs another frame. It only moves along when drawn. */
    waiting: () => !!spark && (spark.dirty || spark.sortDirty),
    /** True once splats are sorted and on screen. */
    settled: () =>
      !!spark &&
      !spark.dirty &&
      !spark.sortDirty &&
      !spark.sorting &&
      spark.activeSplats > 0,
    async decode(file: File): Promise<LocalScene | null> {
      const opened = await mesh(await file.arrayBuffer(), file.name);
      return (
        opened && {
          object: opened.splat,
          mode: "local",
          status: "Scene opened on this device",
          dispose: () => opened.splat.dispose(),
        }
      );
    },
    dispose() {
      disposed = true;
      spark?.dispose();
    },
  };
}
export type SplatDecoder = ReturnType<typeof createSplatDecoder>;
