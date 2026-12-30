import * as THREE from "three";
import {
  longest,
  mainBox,
  spaceAround,
  thin,
  transformed,
  type Cloud,
} from "./space";
import type { Arrangement, Pose } from "./types";
import { uprightTurn } from "./upright";

/** Scenes far smaller or larger than a room are scaled to this many units. */
const ROOM = 8;
const SMALLEST = 2;
const LARGEST = 40;

const COLUMNS = 24,
  ROWS = 15;
const TAN = Math.tan(THREE.MathUtils.degToRad(46 / 2));
const round = (v: THREE.Vector3) => v.toArray().map((n) => +n.toFixed(4));

/**
 * Picks an opening view: one that fills the picture, shows a lot of the scene
 * and has nothing right in front of the camera. Works from inside a room and
 * from outside an object, because it measures instead of assuming either.
 */
export function chooseStart(cloud: Cloud): Pose {
  const points = thin(cloud, 4000);
  const box = mainBox(points);
  const size = longest(box);
  const center = box.getCenter(new THREE.Vector3());
  const height = box.max.y - box.min.y;
  const count = points.length / 3;
  const nearest = new Float32Array(COLUMNS * ROWS);
  const depths = new Float32Array(count);
  const cells = new Int32Array(count);
  const view = new THREE.Matrix4();
  const point = new THREE.Vector3();
  let best = -1;
  let pose: [THREE.Vector3, THREE.Vector3] = [
    center.clone().add(new THREE.Vector3(size * 0.6, size * 0.3, size * 0.8)),
    center,
  ];
  for (let turn = 0; turn < 16; turn++) {
    const side = new THREE.Vector3(
      Math.sin((turn * Math.PI) / 8),
      0,
      Math.cos((turn * Math.PI) / 8),
    );
    for (const away of [0.25, 0.4, 0.55, 0.75, 1, 1.3])
      for (const up of [0.55, 0.8]) {
        const camera = center.clone().addScaledVector(side, size * away);
        camera.y = box.min.y + Math.max(height * up, size * 0.08);
        const target = center.clone().addScaledVector(side, -size * 0.1);
        target.y = box.min.y + height * 0.4;
        view.lookAt(camera, target, new THREE.Vector3(0, 1, 0));
        view.setPosition(camera).invert();
        nearest.fill(Infinity);
        let crowding = 0;
        for (let i = 0; i < count; i++) {
          point.fromArray(points, i * 3).applyMatrix4(view);
          if (point.length() < size * 0.09) crowding++;
          const depth = -point.z;
          cells[i] = -1;
          if (depth <= 0) continue;
          const x = Math.floor(
              ((point.x / depth / TAN / 1.6 + 1) / 2) * COLUMNS,
            ),
            y = Math.floor(((point.y / depth / TAN + 1) / 2) * ROWS);
          if (x < 0 || x >= COLUMNS || y < 0 || y >= ROWS) continue;
          cells[i] = y * COLUMNS + x;
          depths[i] = depth;
          if (depth < nearest[cells[i]]) nearest[cells[i]] = depth;
        }
        let covered = 0,
          blocked = 0,
          seen = 0;
        for (const depth of nearest) {
          if (depth === Infinity) continue;
          covered++;
          if (depth < size * 0.18) blocked++;
        }
        for (let i = 0; i < count; i++)
          if (cells[i] >= 0 && depths[i] < nearest[cells[i]] + size * 0.12)
            seen++;
        const cellCount = COLUMNS * ROWS;
        const value =
          (covered / cellCount) *
          Math.sqrt(seen / count) *
          Math.max(0, 1 - (3 * blocked) / cellCount) *
          Math.max(0, 1 - (40 * crowding) / count);
        if (value > best) {
          best = value;
          pose = [camera, target];
        }
      }
  }
  return { camera: round(pose[0]), target: round(pose[1]) };
}

/** Turns a file upright, brings it to room size and picks where to start. */
export function arrange(
  cloud: Cloud,
  given: Partial<Arrangement> = {},
): Arrangement {
  const transform = given.transform
    ? new THREE.Matrix4().fromArray(given.transform)
    : given.startView
      ? // Whoever chose a view of this file saw it as it is.
        new THREE.Matrix4()
      : roomSized(cloud, uprightTurn(cloud));
  return {
    transform: [...transform.elements],
    startView: given.startView ?? chooseStart(transformed(cloud, transform)),
  };
}

/** Leaves a scene of ordinary size where it is, so its own measurements hold. */
function roomSized(cloud: Cloud, turn: THREE.Matrix4) {
  const box = mainBox(transformed(thin(cloud, 5000), turn));
  const size = longest(box);
  const center = box.getCenter(new THREE.Vector3());
  if (size >= SMALLEST && size <= LARGEST && center.length() <= LARGEST)
    return turn;
  const scale = size >= SMALLEST && size <= LARGEST ? 1 : ROOM / size;
  return turn
    .premultiply(
      new THREE.Matrix4().makeTranslation(-center.x, -box.min.y, -center.z),
    )
    .premultiply(new THREE.Matrix4().makeScale(scale, scale, scale));
}

/** The arrangement after turning the scene around its own middle. */
export function turned(
  cloud: Cloud,
  { transform }: Arrangement,
  turn: THREE.Matrix4,
): Arrangement {
  const before = new THREE.Matrix4().fromArray(transform);
  const center = mainBox(transformed(cloud, before)).getCenter(
    new THREE.Vector3(),
  );
  const after = before
    .premultiply(
      new THREE.Matrix4().makeTranslation(-center.x, -center.y, -center.z),
    )
    .premultiply(turn)
    .premultiply(
      new THREE.Matrix4().makeTranslation(center.x, center.y, center.z),
    );
  return arrange(cloud, { transform: [...after.elements] });
}

export const spaceOf = (cloud: Cloud, { transform, startView }: Arrangement) =>
  spaceAround(
    transformed(cloud, new THREE.Matrix4().fromArray(transform)),
    new THREE.Vector3().fromArray(startView.camera),
  );
