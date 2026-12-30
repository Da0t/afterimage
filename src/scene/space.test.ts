import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { mainBox, nearestAlong, spaceAround, thin, walk } from "./space";

const vector = (...at: [number, number, number]) => new THREE.Vector3(...at);

describe("space", () => {
  it("ignores a few strays when measuring a scene", () => {
    const cloud = new Float32Array(3000);
    for (let i = 0; i < 1000; i++)
      cloud.set([(i % 10) / 2, i / 500, (i % 7) / 2], i * 3);
    cloud.set([900, 900, 900], 0);
    const box = mainBox(cloud);
    expect(box.max.x).toBeLessThan(5);
    expect(box.max.y).toBeLessThan(2.1);
  });
  it("never measures a single point as nothing", () => {
    const { size, bounds } = spaceAround(
      new Float32Array([1, 2, 3]),
      vector(1, 2, 3),
    );
    expect(size).toBeGreaterThan(0);
    expect(bounds.containsPoint(vector(1, 2, 3))).toBe(true);
  });
  it("thins evenly", () => {
    const cloud = new Float32Array(300).map((_, i) => Math.floor(i / 3));
    expect(Array.from(thin(cloud, 4))).toEqual([
      0, 0, 0, 25, 25, 25, 50, 50, 50, 75, 75, 75,
    ]);
  });
  it("walks where the camera faces", () => {
    const camera = vector(0, 1, 0),
      target = vector(2, 0, 0);
    const bounds = new THREE.Box3(vector(-5, 0, -5), vector(5, 3, 5));
    walk(camera, target, 1, 0, bounds);
    expect(camera.toArray()).toEqual([1, 1, 0]);
    walk(camera, target, 0, 1, bounds);
    expect(camera.toArray()).toEqual([1, 1, 1]);
    expect(target.toArray()).toEqual([3, 0, 1]);
  });
  it("stops at the bounds without turning", () => {
    const camera = vector(0, 1, 0),
      target = vector(0, 1, -2);
    const bounds = new THREE.Box3(vector(-5, 0, -1), vector(5, 3, 5));
    walk(camera, target, 9, 0, bounds);
    expect(camera.z).toBe(-1);
    expect(target.z).toBe(-3);
  });
  it("finds the nearest point beside a ray, and none in empty space", () => {
    const cloud = new Float32Array([0, 0.02, -5, 0, 0.01, -3, 0, 2, -1]);
    const still = new THREE.Matrix4();
    const ahead = new THREE.Ray(vector(0, 0, 0), vector(0, 0, -1));
    expect(nearestAlong(cloud, still, ahead)!.z).toBe(-3);
    const aside = new THREE.Ray(vector(0, 0, 0), vector(1, 0, 0));
    expect(nearestAlong(cloud, still, aside)).toBe(null);
  });
});
