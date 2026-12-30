import * as THREE from "three";

/** Points as x, y, z, x, y, z and so on. */
export type Cloud = Float32Array;

/** Where a scene is, how large it is, and where the camera may go in it. */
export type Space = {
  /** Most of the scene. Strays far outside it are ignored. */
  box: THREE.Box3;
  /** The longest side of the box. Steps, reach and distances follow from it. */
  size: number;
  /** The camera stays in here. */
  bounds: THREE.Box3;
};

/** At most `limit` points, evenly picked. */
export function thin(cloud: Cloud, limit: number): Cloud {
  const count = cloud.length / 3;
  if (count <= limit) return cloud;
  const picked = new Float32Array(limit * 3);
  for (let i = 0; i < limit; i++) {
    const from = Math.floor((i * count) / limit) * 3;
    picked.set(cloud.subarray(from, from + 3), i * 3);
  }
  return picked;
}

export function transformed(cloud: Cloud, matrix: THREE.Matrix4): Cloud {
  const moved = cloud.slice();
  const point = new THREE.Vector3();
  for (let i = 0; i < moved.length; i += 3)
    point.fromArray(moved, i).applyMatrix4(matrix).toArray(moved, i);
  return moved;
}

/** Only the points inside the box. */
export function within(cloud: Cloud, box: THREE.Box3): Cloud {
  const point = new THREE.Vector3();
  const kept: number[] = [];
  for (let i = 0; i < cloud.length; i += 3)
    if (box.containsPoint(point.fromArray(cloud, i)))
      kept.push(point.x, point.y, point.z);
  return new Float32Array(kept);
}

/** The values at the given fractions of the sorted heights along one direction. */
export function spread(cloud: Cloud, along: THREE.Vector3, at: number[]) {
  const values = new Float32Array(cloud.length / 3);
  for (let i = 0; i < values.length; i++)
    values[i] =
      cloud[i * 3] * along.x +
      cloud[i * 3 + 1] * along.y +
      cloud[i * 3 + 2] * along.z;
  values.sort();
  return at.map((f) => values[Math.round(f * (values.length - 1))]);
}

const AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];

/** The box around most of the points, never flat. */
export function mainBox(cloud: Cloud) {
  const sides = AXES.map((axis) => {
    const [low, lower, upper, high] = spread(
      cloud,
      axis,
      [0.02, 0.1, 0.9, 0.98],
    );
    // Splat files can hold a far shell of sky. It is not part of the place.
    const reach = (upper - lower) * 0.4;
    return [Math.max(low, lower - reach), Math.min(high, upper + reach)];
  });
  const box = new THREE.Box3(
    new THREE.Vector3(...sides.map(([low]) => low)),
    new THREE.Vector3(...sides.map(([, high]) => high)),
  );
  const size = longest(box);
  return box.expandByScalar(size > 0 ? size * 0.005 : 0.5);
}

export function longest(box: THREE.Box3) {
  const { x, y, z } = box.getSize(new THREE.Vector3());
  return Math.max(x, y, z);
}

/** Lets the camera walk a little past the walls, but not through the floor. */
export function spaceAround(cloud: Cloud, start: THREE.Vector3): Space {
  const box = mainBox(cloud);
  const size = longest(box);
  const bounds = box.clone();
  bounds.min.x -= size * 0.1;
  bounds.min.z -= size * 0.1;
  bounds.max.x += size * 0.1;
  bounds.max.z += size * 0.1;
  bounds.min.y += Math.min(size * 0.03, (box.max.y - box.min.y) * 0.25);
  bounds.max.y += size * 0.2;
  // A scene framed from outside can be walked around on that side too.
  if (!bounds.containsPoint(start))
    bounds.union(
      new THREE.Box3(start, start).expandByVector(
        new THREE.Vector3(size * 0.1, 0, size * 0.1),
      ),
    );
  return { box, size, bounds };
}

/** How far beside a ray a point still counts as hit, as a share of its distance. */
const BESIDE = 0.025;
/** Tried next, because sparse scenes have wide gaps. */
const FAR_BESIDE = 0.07;

/** The nearest point that a ray passes close to, in the room's coordinates. */
export function nearestAlong(
  cloud: Cloud,
  matrix: THREE.Matrix4,
  { origin, direction }: THREE.Ray,
) {
  const point = new THREE.Vector3();
  const found = [BESIDE, FAR_BESIDE].map((reach) => ({
    reach,
    ahead: Infinity,
    spot: null as THREE.Vector3 | null,
  }));
  for (let i = 0; i < cloud.length; i += 3) {
    point.fromArray(cloud, i).applyMatrix4(matrix).sub(origin);
    const ahead = point.dot(direction);
    if (ahead <= 0) continue;
    const beside = Math.sqrt(Math.max(0, point.lengthSq() - ahead * ahead));
    for (const best of found)
      if (beside < ahead * best.reach && ahead < best.ahead) {
        best.ahead = ahead;
        best.spot = point.clone().add(origin);
      }
  }
  return found[0].spot ?? found[1].spot;
}

/**
 * Moves a camera and its target together, ahead and to the right of where it
 * faces, and stops at the bounds without turning the view.
 */
export function walk(
  camera: THREE.Vector3,
  target: THREE.Vector3,
  ahead: number,
  right: number,
  bounds: THREE.Box3,
) {
  const facing = target.clone().sub(camera).setY(0);
  // Looking straight down there is no ahead, so keep to the axes.
  if (facing.lengthSq() < 1e-8) facing.set(0, 0, -1);
  facing.normalize();
  const wanted = camera
    .clone()
    .addScaledVector(facing, ahead)
    .addScaledVector(new THREE.Vector3(-facing.z, 0, facing.x), right);
  const moved = bounds.clampPoint(wanted, new THREE.Vector3()).sub(camera);
  camera.add(moved);
  target.add(moved);
}
