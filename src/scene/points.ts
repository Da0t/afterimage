import * as THREE from "three";
import { createLight, type OpenScene } from "./open-scene";
import { pointSceneSchema } from "./point-format";
import { nearestAlong, thin } from "./space";

export const isPointScene = (file: File) =>
  file.name.toLowerCase().endsWith(".room.json");

export async function openPoints(file: File): Promise<OpenScene> {
  const parsed = pointSceneSchema.parse(JSON.parse(await file.text()));
  const count = parsed.points.length;
  const vertices = new Float32Array(count * 3),
    colors = new Float32Array(count * 3);
  const color = new THREE.Color();
  parsed.points.forEach(([x, y, z, r, g, b], i) => {
    vertices.set([x, y, z], i * 3);
    color
      .setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace)
      .toArray(colors, i * 3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const spot = { value: new THREE.Vector4(0, 0, 0, 1) },
    level = { value: 1 };
  const material = new THREE.PointsMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { spot, level });
    shader.vertexShader = shader.vertexShader
      .replace(
        "void main() {",
        "uniform vec4 spot;\nuniform float level;\nvoid main() {",
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        float away = distance((modelMatrix * vec4(position, 1.0)).xyz, spot.xyz);
        vColor.rgb *= mix(1.0, level, smoothstep(0.65, 1.35, away / spot.w));`,
      );
  };
  const points = new THREE.Points(geometry, material);

  return {
    object: points,
    mode: "points",
    status: `${parsed.registeredImages} of ${parsed.inputImages} photos registered. Sparse point reconstruction.`,
    count,
    cloud: thin(vertices, 40_000),
    startView: parsed.startView,
    place(transform, size) {
      transform.decompose(points.position, points.quaternion, points.scale);
      points.updateMatrixWorld();
      material.size = size * 0.006;
    },
    surfaceAt: (ray) => nearestAlong(vertices, points.matrixWorld, ray.ray),
    ...createLight(
      ([x, y, z], reach) => spot.value.set(x, y, z, reach),
      (next) => {
        level.value = next;
      },
    ),
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
