import * as THREE from "three";
import type { SparkRenderer } from "@sparkjsdev/spark";
import { createLight, type OpenScene } from "./open-scene";
import { nearestAlong, type Cloud } from "./space";

const SAMPLE = 40_000;
/** Fainter splats are haze, not surfaces. */
const SOLID = 0.3;

/**
 * Opens splats with Spark, which loads on first use. Spark needs one renderer
 * object in the scene, so this adds it once and removes it on dispose.
 */
export function createSplats(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
) {
  let spark: SparkRenderer | undefined;
  let disposed = false;
  let reach = Math.sqrt(8);
  return {
    /** Resolves to null if the viewer closed while the scene was loading. */
    async open(bytes: ArrayBuffer, name: string): Promise<OpenScene | null> {
      const library = await import("@sparkjsdev/spark");
      if (disposed) return null;
      if (!spark) {
        spark = new library.SparkRenderer({
          renderer,
          // Finer color steps, or the dimmed parts of the room show bands.
          accumExtSplats: true,
          maxStdDev: reach,
        });
        scene.add(spark);
      }
      const splat = new library.SplatMesh({
        fileBytes: new Uint8Array(bytes),
        fileName: name,
      });
      try {
        await splat.initialized;
      } catch (error) {
        splat.dispose();
        throw error;
      }
      const count = splat.numSplats;
      const cloud = sample(splat, count);
      if (disposed || !cloud.length) {
        splat.dispose();
        if (disposed) return null;
        throw new Error("The file has no visible splats");
      }

      // Everything outside this ball is multiplied by its color. It belongs to
      // no object, so its position and radius are the room's, not the file's.
      const shade = new library.SplatEditSdf({
        type: library.SplatEditSdfType.SPHERE,
        invert: true,
        opacity: 1,
        color: new THREE.Color(1, 1, 1),
      });
      const edit = new library.SplatEdit({
        rgbaBlendMode: library.SplatEditRgbaBlendMode.MULTIPLY,
        sdfs: [shade],
      });
      splat.edits = [edit];

      return {
        object: splat,
        mode: "local",
        status: "Scene opened on this device",
        count,
        cloud,
        place(transform) {
          transform.decompose(splat.position, splat.quaternion, splat.scale);
          splat.updateMatrixWorld();
        },
        surfaceAt(ray, size) {
          const hits = ray.intersectObject(splat);
          // A single splat floating in the air is not a surface.
          const solid = hits.find(
            (hit, i) =>
              hits[i + 1] && hits[i + 1].distance - hit.distance < size * 0.02,
          );
          return (
            (solid ?? hits[0])?.point ??
            // Between splats, the closest one is what the person meant.
            nearestAlong(cloud, splat.matrixWorld, ray.ray)
          );
        },
        ...createLight(
          (position, reach) => {
            shade.position.fromArray(position);
            shade.radius = reach;
            edit.softEdge = reach * 0.67;
          },
          (level) => shade.color.setScalar(level),
        ),
        dispose: () => splat.dispose(),
      };
    },
    /** How much of each splat is drawn. Less is faster and slightly harder edged. */
    setReach(next: number) {
      reach = next;
      if (spark) spark.maxStdDev = next;
    },
    /** True when Spark needs another frame. It only moves along when drawn. */
    waiting: () => !!spark && (spark.dirty || spark.sortDirty),
    /** True once splats are sorted and on screen. */
    settled: () =>
      !!spark &&
      !spark.dirty &&
      !spark.sortDirty &&
      !spark.sorting &&
      spark.activeSplats > 0,
    dispose() {
      disposed = true;
      spark?.dispose();
    },
  };
}
export type Splats = ReturnType<typeof createSplats>;

/** Centers of evenly picked solid splats. */
function sample(
  splat: {
    forEachSplat: (
      each: (
        index: number,
        center: THREE.Vector3,
        scales: THREE.Vector3,
        turn: THREE.Quaternion,
        opacity: number,
      ) => void,
    ) => void;
  },
  count: number,
): Cloud {
  const every = Math.max(1, Math.floor(count / SAMPLE));
  const solid: number[] = [],
    all: number[] = [];
  splat.forEachSplat((index, center, _scales, _turn, opacity) => {
    if (index % every) return;
    all.push(center.x, center.y, center.z);
    if (opacity > SOLID) solid.push(center.x, center.y, center.z);
  });
  return new Float32Array(solid.length > all.length / 10 ? solid : all);
}
