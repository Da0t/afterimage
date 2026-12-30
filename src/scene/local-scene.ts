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
  return {
    /** Resolves to null if the viewer closed while Spark was loading. */
    async decode(file: File): Promise<LocalScene | null> {
      const { SplatMesh, SparkRenderer } = await import("@sparkjsdev/spark");
      if (disposed) return null;
      if (!spark) {
        spark = new SparkRenderer({ renderer });
        scene.add(spark);
      }
      const splat = new SplatMesh({
        fileBytes: new Uint8Array(await file.arrayBuffer()),
        fileName: file.name,
      });
      await splat.initialized;
      return {
        object: splat,
        mode: "local",
        status: "Scene opened on this device",
        dispose: () => splat.dispose(),
      };
    },
    dispose() {
      disposed = true;
      spark?.dispose();
    },
  };
}
