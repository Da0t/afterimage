import * as THREE from "three";
import { longest, mainBox, thin, within, type Cloud } from "./space";

const UP = new THREE.Vector3(0, 1, 0);

/** Scans lean when a camera was held at an angle. More than this is a slope. */
const MAX_LEAN = 24;
/**
 * The share of all points that one thin layer must hold to be called a floor.
 * Scanned rooms hold 14% or more, photo reconstructions without a floor under 10%.
 */
const FLOOR_SHARE = 0.1;
/** A wrong half turn is worse than a missed one, so it needs a clearer floor. */
const FLOOR_SHARE_TO_TURN_OVER = 0.12;
/** How much more a leveled floor must hold before a scan is turned at all. */
const CLEARLY_MORE = 1.2;
/** Ceilings are flat too, so only a far better floor turns a scan over. */
const FAR_MORE = 3;

const degrees = THREE.MathUtils.degToRad;

/**
 * The share of the points in the fullest thin layer near the bottom, for a
 * given up. Only a level floor puts many points at one height down there.
 */
function floorShare(cloud: Cloud, up: THREE.Vector3, width: number) {
  const count = cloud.length / 3;
  const layers = new Map<number, number>();
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i < cloud.length; i += 3) {
    // Shared between two neighbors, so a floor on an edge counts the same.
    const at =
      (cloud[i] * up.x + cloud[i + 1] * up.y + cloud[i + 2] * up.z) / width;
    const layer = Math.floor(at),
      part = at - layer;
    layers.set(layer, (layers.get(layer) ?? 0) + 1 - part);
    layers.set(layer + 1, (layers.get(layer + 1) ?? 0) + part);
    low = Math.min(low, layer);
    high = Math.max(high, layer);
  }
  let most = 0;
  for (const [layer, held] of layers)
    if (layer - low <= (high - low) * 0.3) most = Math.max(most, held);
  return most / count;
}

/** The direction near y or its opposite that gives the best floor. */
function bestFloor(points: Cloud, width: number, sign: 1 | -1) {
  const lean = (x: number, z: number) =>
    new THREE.Vector3(Math.tan(degrees(x)), 1, Math.tan(degrees(z)))
      .normalize()
      .multiplyScalar(sign);
  const share = (x: number, z: number, layer: number) =>
    Math.hypot(x, z) > MAX_LEAN ? 0 : floorShare(points, lean(x, z), layer);
  let best = { x: 0, z: 0, share: 0 };
  const consider = (x: number, z: number, layer: number) => {
    const value = share(x, z, layer);
    if (value <= best.share) return false;
    best = { x, z, share: value };
    return true;
  };
  // Thick layers first. A thin one misses the floor unless the lean is close.
  for (let x = -MAX_LEAN; x <= MAX_LEAN; x += 2)
    for (let z = -MAX_LEAN; z <= MAX_LEAN; z += 2) consider(x, z, width * 3);
  for (const [step, thickness] of [
    [1, 3],
    [1, 1],
    [0.5, 1],
    [0.25, 1],
  ]) {
    const layer = width * thickness;
    best.share = share(best.x, best.z, layer);
    let better = true;
    while (better) {
      const { x, z } = best;
      better = [
        consider(x + step, z, layer),
        consider(x - step, z, layer),
        consider(x, z + step, layer),
        consider(x, z - step, layer),
      ].some(Boolean);
    }
  }
  const before = share(0, 0, width);
  const found = best.share >= FLOOR_SHARE && best.share > before * CLEARLY_MORE;
  return found
    ? { share: best.share, up: lean(best.x, best.z) }
    : { share: before, up: lean(0, 0) };
}

/**
 * Turns a scan so its floor is level and at the bottom. Scans without a clear
 * floor, such as sparse points, are left as they are.
 */
export function uprightTurn(cloud: Cloud) {
  const thinned = thin(cloud, 6000);
  const box = mainBox(thinned);
  const points = within(thinned, box);
  const width = longest(box) / 120;
  const as = bestFloor(points, width, 1);
  const over = bestFloor(points, width, -1);
  const lay = (up: THREE.Vector3) =>
    new THREE.Matrix4().makeRotationFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(up, UP),
    );
  if (
    over.share >= FLOOR_SHARE_TO_TURN_OVER &&
    over.share > as.share * FAR_MORE
  )
    return lay(over.up.applyMatrix4(turnedOver)).multiply(turnedOver);
  return lay(as.up);
}
/** Half a turn around the line of sight. */
export const turnedOver = new THREE.Matrix4().makeRotationZ(Math.PI);

/**
 * The turn that makes the surface around `spot` level, given that `camera` sees
 * its upper side. Null when there is no flat surface there.
 */
export function levelingTurn(
  cloud: Cloud,
  spot: THREE.Vector3,
  camera: THREE.Vector3,
  reach: number,
) {
  const near: THREE.Vector3[] = [];
  for (let i = 0; i < cloud.length; i += 3) {
    const point = new THREE.Vector3().fromArray(cloud, i);
    if (point.distanceTo(spot) < reach) near.push(point);
  }
  if (near.length < 12) return null;
  // Try planes through three points and keep the one most points lie on, so
  // chair legs and strays do not tip the floor. Fixed picks, for a stable answer.
  let pick = 1;
  const next = () => {
    pick = (pick * 48271) % 2147483647;
    return near[pick % near.length];
  };
  const close = reach * 0.06;
  let floor: THREE.Vector3[] = [];
  const plane = new THREE.Plane();
  for (let i = 0; i < 200; i++) {
    plane.setFromCoplanarPoints(next(), next(), next());
    if (plane.normal.lengthSq() < 0.5) continue;
    if (Math.abs(plane.distanceToPoint(spot)) > close * 2) continue;
    const on = near.filter((p) => Math.abs(plane.distanceToPoint(p)) < close);
    if (on.length > floor.length) floor = on;
  }
  if (floor.length < Math.max(8, near.length * 0.3)) return null;
  // A small patch gives a rough angle. The rest of the floor sharpens it.
  let normal = planeNormal(floor);
  for (const wider of [2, 3, 4]) {
    const center = middle(floor);
    plane.setFromNormalAndCoplanarPoint(normal, center);
    const more: THREE.Vector3[] = [];
    for (let i = 0; i < cloud.length; i += 3) {
      const point = new THREE.Vector3().fromArray(cloud, i);
      if (
        point.distanceTo(spot) < reach * wider &&
        Math.abs(plane.distanceToPoint(point)) < close
      )
        more.push(point);
    }
    if (more.length < floor.length) break;
    floor = more;
    normal = planeNormal(floor);
  }
  if (normal.dot(camera.clone().sub(spot)) < 0) normal.negate();
  return new THREE.Matrix4().makeRotationFromQuaternion(
    new THREE.Quaternion().setFromUnitVectors(normal, UP),
  );
}

const middle = (points: THREE.Vector3[]) =>
  points
    .reduce((sum, p) => sum.add(p), new THREE.Vector3())
    .divideScalar(points.length);

/** The direction in which the points vary least. */
function planeNormal(points: THREE.Vector3[]) {
  const center = middle(points);
  let xx = 0,
    xy = 0,
    xz = 0,
    yy = 0,
    yz = 0,
    zz = 0;
  for (const p of points) {
    const x = p.x - center.x,
      y = p.y - center.y,
      z = p.z - center.z;
    xx += x * x;
    xy += x * y;
    xz += x * z;
    yy += y * y;
    yz += y * z;
    zz += z * z;
  }
  // The largest of these cross products is the best conditioned.
  return [
    new THREE.Vector3(yy * zz - yz * yz, xz * yz - xy * zz, xy * yz - xz * yy),
    new THREE.Vector3(xz * yz - xy * zz, xx * zz - xz * xz, xy * xz - yz * xx),
    new THREE.Vector3(xy * yz - xz * yy, xy * xz - yz * xx, xx * yy - xy * xy),
  ]
    .reduce((best, n) => (n.lengthSq() > best.lengthSq() ? n : best))
    .normalize();
}
