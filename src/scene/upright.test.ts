import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { arrange, chooseStart, turned } from "./framing";
import { longest, mainBox, transformed, type Cloud } from "./space";
import { levelingTurn, uprightTurn } from "./upright";

const UP = new THREE.Vector3(0, 1, 0);

/** A made-up room: a floor, two walls and a table, with some measuring noise. */
function room({ flat = true } = {}): Cloud {
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const points: number[] = [];
  const add = (x: number, y: number, z: number) =>
    points.push(x, y + random() * 0.02, z);
  for (let i = 0; flat && i < 1200; i++) add(random() * 5, 0, random() * 4);
  for (let i = 0; i < 700; i++) add(random() * 5, random() * 2.4, 0);
  for (let i = 0; i < 700; i++) add(0, random() * 2.4, random() * 4);
  for (let i = 0; flat && i < 200; i++) add(2 + random(), 0.7, 1.5 + random());
  return new Float32Array(points);
}
const turn = (axis: [number, number, number], degrees: number) =>
  new THREE.Matrix4().makeRotationAxis(
    new THREE.Vector3(...axis).normalize(),
    THREE.MathUtils.degToRad(degrees),
  );
/** How far the room still leans after both turns, in degrees. */
const leftOver = (...turns: THREE.Matrix4[]) => {
  const up = UP.clone();
  for (const matrix of turns) up.transformDirection(matrix);
  return THREE.MathUtils.radToDeg(up.angleTo(UP));
};

describe("turning a scan upright", () => {
  it.each([
    [[1, 0, 0], 12],
    [[0.4, 0, 0.9], -20],
    [[0, 0, 1], 180],
    [[1, 0, 0], 171],
  ] as const)("undoes a turn around %j of %d degrees", (axis, degrees) => {
    const lean = turn([...axis], degrees);
    const found = uprightTurn(transformed(room(), lean));
    expect(leftOver(lean, found)).toBeLessThan(1.5);
  });
  it("leaves a level room alone", () => {
    expect(leftOver(uprightTurn(room()))).toBe(0);
  });
  it("does not guess from walls alone", () => {
    const lean = turn([1, 0, 0], 12);
    const found = uprightTurn(transformed(room({ flat: false }), lean));
    expect(leftOver(found)).toBe(0);
  });
  it("levels a room lying on its side from one spot on the floor", () => {
    const lean = turn([0, 0, 1], 90);
    const spot = new THREE.Vector3(3.5, 0, 3).applyMatrix4(lean);
    const camera = new THREE.Vector3(4, 1.6, 4).applyMatrix4(lean);
    const found = levelingTurn(transformed(room(), lean), spot, camera, 0.8)!;
    expect(leftOver(lean, found)).toBeLessThan(1.5);
  });
  it("finds nothing to level in empty space", () => {
    const spot = new THREE.Vector3(3, 1.6, 3);
    expect(levelingTurn(room(), spot, new THREE.Vector3(4, 2, 4), 0.5)).toBe(
      null,
    );
  });
});

describe("arranging a file", () => {
  it("starts on the open side, looking at the room", () => {
    const { camera, target } = chooseStart(room());
    // The walls stand at x 0 and z 0.
    expect(camera[0] + camera[2]).toBeGreaterThan(target[0] + target[2]);
    expect(camera[1]).toBeGreaterThan(0.5);
  });
  it("brings a tiny or distant scan to room size", () => {
    const tiny = transformed(
      room(),
      new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).setPosition(300, 0, 0),
    );
    const { transform } = arrange(tiny);
    const box = mainBox(
      transformed(tiny, new THREE.Matrix4().fromArray(transform)),
    );
    expect(longest(box)).toBeCloseTo(8, 0);
    expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(5);
  });
  it("uses a stored arrangement exactly", () => {
    const stored = {
      transform: turn([1, 0, 0], 40).toArray(),
      startView: { camera: [1, 2, 3], target: [0, 1, 0] },
    };
    expect(arrange(room(), stored)).toEqual(stored);
  });
  it("trusts a file that comes with a view", () => {
    const startView = { camera: [1, 2, 3], target: [0, 1, 0] };
    const leaning = transformed(room(), turn([1, 0, 0], 12));
    expect(arrange(leaning, { startView })).toEqual({
      transform: [...new THREE.Matrix4().elements],
      startView,
    });
  });
  it("turns over and back again", () => {
    const before = arrange(room());
    const half = new THREE.Matrix4().makeRotationZ(Math.PI);
    const after = turned(room(), turned(room(), before, half), half);
    after.transform.forEach((n, i) =>
      expect(n).toBeCloseTo(before.transform[i], 4),
    );
  });
});
