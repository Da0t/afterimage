import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** Width, height and depth of the model room, in meters. The floor is y = 0. */
const ROOM = { w: 7, h: 2.8, d: 6 };

/**
 * The room's own paint. The interface takes its red from here: it is the
 * afterimage of this green, the color an eye keeps after looking at the wall.
 */
const PAINT = {
  wall: "#7fa394",
  ceiling: "#e4e8e4",
  trim: "#eceeea",
  floor: "#9a6b45",
  wood: "#8a5a37",
  darkWood: "#5b3d2a",
  chair: "#c79a3f",
  rug: "#34506a",
  rugEdge: "#d3b57c",
  cloth: "#e7e4da",
  metal: "#3a3f3d",
  sky: "#dcebf2",
};

type Vec = [x: number, y: number, z: number];

/**
 * A model living room. It is drawn from boxes and never presented as a scan.
 * Surfaces are one sided, so a wall between the camera and the room is not drawn.
 */
export function createStudy() {
  const group = new THREE.Group();
  const solids = new THREE.Group();
  group.add(solids);
  const materials = new Map<string, THREE.MeshLambertMaterial>();
  const disposables: { dispose: () => void }[] = [];

  const paint = (color: string) => {
    let material = materials.get(color);
    if (!material) {
      material = new THREE.MeshLambertMaterial({ color });
      materials.set(color, material);
    }
    return material;
  };
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    [x, y, z]: Vec,
    parent: THREE.Object3D = solids,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    disposables.push(geometry);
    return mesh;
  };
  const box = (size: Vec, at: Vec, color: string, parent?: THREE.Object3D) =>
    add(new THREE.BoxGeometry(...size), paint(color), at, parent);
  const soft = (
    size: Vec,
    at: Vec,
    color: string,
    parent?: THREE.Object3D,
    radius = 0.06,
  ) =>
    add(new RoundedBoxGeometry(...size, 3, radius), paint(color), at, parent);
  const rod = (
    radius: number,
    height: number,
    at: Vec,
    color: string,
    parent?: THREE.Object3D,
    top = radius,
  ) =>
    add(
      new THREE.CylinderGeometry(top, radius, height, 24),
      paint(color),
      at,
      parent,
    );
  // Both sides of a wall stop the sun, so no light leaks in at the corners.
  const wallPaint = paint(PAINT.wall);
  wallPaint.shadowSide = THREE.DoubleSide;
  /** A wall panel that faces into the room. It runs a little past its corners. */
  const panel = (w: number, h: number, at: Vec, turn: number) => {
    const geometry = new THREE.PlaneGeometry(w + 0.02, h + 0.02);
    add(geometry, wallPaint, at).rotation.y = turn;
  };
  const shade = drawShade();
  disposables.push(shade);
  const shadeMaterial = new THREE.MeshBasicMaterial({
    map: shade,
    transparent: true,
    depthWrite: false,
  });
  disposables.push(shadeMaterial);
  /** The soft dark patch where something stands on the floor. */
  const ground = (x: number, z: number, w: number, d: number, y = 0.003) => {
    const mesh = add(new THREE.PlaneGeometry(w, d), shadeMaterial, [x, y, z]);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = false;
  };

  const { w, h, d } = ROOM;
  const left = -w / 2,
    back = -d / 2;

  // Floor boards.
  const boards = drawBoards();
  const floorMaterial = new THREE.MeshLambertMaterial({ map: boards });
  disposables.push(boards, floorMaterial);
  add(new THREE.PlaneGeometry(w, d), floorMaterial, [0, 0, 0]).rotation.x =
    -Math.PI / 2;
  const ceilingMaterial = new THREE.MeshBasicMaterial({ color: "#cfd6d0" });
  disposables.push(ceilingMaterial);
  const ceiling = add(new THREE.PlaneGeometry(w, d), ceilingMaterial, [
    0,
    h,
    0,
  ]);
  ceiling.rotation.x = Math.PI / 2;

  // Walls. The left one is built around the window.
  const win = { z0: -0.6, z1: 1.3, y0: 0.85, y1: 2.25 };
  const winZ = (win.z0 + win.z1) / 2,
    winW = win.z1 - win.z0,
    winY = (win.y0 + win.y1) / 2,
    winH = win.y1 - win.y0;
  panel(w, h, [0, h / 2, back], 0);
  panel(w, h, [0, h / 2, d / 2], Math.PI);
  panel(d, h, [w / 2, h / 2, 0], -Math.PI / 2);
  const side = Math.PI / 2;
  panel(win.z0 - back, h, [left, h / 2, (back + win.z0) / 2], side);
  panel(d / 2 - win.z1, h, [left, h / 2, (win.z1 + d / 2) / 2], side);
  panel(winW, win.y0, [left, win.y0 / 2, winZ], side);
  panel(winW, h - win.y1, [left, (h + win.y1) / 2, winZ], side);

  // Unseen slabs outside the corner and the roof line, where sun would leak in.
  const blocker = new THREE.MeshBasicMaterial({
    colorWrite: false,
    depthWrite: false,
  });
  disposables.push(blocker);
  const block = (size: Vec, at: Vec) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), blocker);
    mesh.position.set(...at);
    mesh.castShadow = true;
    group.add(mesh);
    disposables.push(mesh.geometry);
  };
  block([0.3, h + 0.6, 0.8], [left - 0.16, h / 2, back + 0.2]);
  block([w + 1, 0.3, d + 1], [0, h + 0.16, 0]);

  // Trim, window and what is outside it.
  const skirting = 0.12;
  box([w, skirting, 0.02], [0, skirting / 2, back + 0.01], PAINT.trim);
  box([0.02, skirting, d], [left + 0.01, skirting / 2, 0], PAINT.trim);
  const skyMaterial = new THREE.MeshBasicMaterial({ color: PAINT.sky });
  disposables.push(skyMaterial);
  const sky = add(new THREE.PlaneGeometry(winW, winH), skyMaterial, [
    left - 0.03,
    winY,
    winZ,
  ]);
  sky.rotation.y = side;
  sky.castShadow = false;
  const frame = 0.07;
  for (const z of [win.z0, winZ, win.z1])
    box([0.1, winH, frame], [left, winY, z], PAINT.trim);
  for (const y of [win.y0, winY + 0.25, win.y1])
    box([0.1, frame, winW], [left, y, winZ], PAINT.trim);
  box([0.24, 0.04, winW + 0.2], [left + 0.1, win.y0 - 0.02, winZ], PAINT.trim);
  for (const [z, width] of [
    [win.z0 - 0.17, 0.4],
    [win.z1 + 0.17, 0.4],
  ])
    for (let i = 0; i < 5; i++)
      rod(
        0.045,
        2.1,
        [left + 0.12, 1.33, z - width / 2 + (i + 0.5) * (width / 5)],
        PAINT.cloth,
      );
  const rail = rod(0.015, winW + 1, [left + 0.12, 2.4, winZ], PAINT.metal);
  rail.rotation.x = side;

  // The door, with pencil marks on its frame where someone measured heights.
  const door = 2.45;
  box([0.86, 2.05, 0.04], [door, 1.025, back + 0.02], PAINT.trim);
  for (const x of [door - 0.48, door + 0.48])
    box([0.1, 2.12, 0.07], [x, 1.06, back + 0.035], PAINT.trim);
  box([1.06, 0.1, 0.07], [door, 2.12, back + 0.035], PAINT.trim);
  for (const y of [0.55, 1.4])
    box([0.56, 0.62, 0.02], [door, y, back + 0.045], PAINT.ceiling);
  rod(0.03, 0.06, [door - 0.34, 1, back + 0.08], PAINT.metal).rotation.x = side;
  for (const y of [0.86, 0.97, 1.05, 1.16, 1.24, 1.37, 1.46])
    box([0.07, 0.008, 0.004], [door - 0.485, y, back + 0.072], PAINT.metal);

  // A pale ring in the corner where the boards never saw the sun.
  const worn = new THREE.MeshLambertMaterial({
    color: "#b98a60",
    transparent: true,
    opacity: 0.55,
  });
  disposables.push(worn);
  const ring = add(
    new THREE.CircleGeometry(0.42, 40),
    worn,
    [-2.75, 0.004, -2.25],
  );
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;

  ground(-2.55, 0.75, 1.5, 1.5);
  ground(-2.75, -0.25, 0.75, 0.75);
  ground(-0.75, back + 0.3, 2.5, 1);
  ground(1.35, -0.95, 2.6, 2.1);

  // Rug.
  box([2.7, 0.012, 1.8], [-0.35, 0.006, 0.55], PAINT.rugEdge);
  box([2.5, 0.014, 1.6], [-0.35, 0.008, 0.55], PAINT.rug);
  box([2.1, 0.016, 1.2], [-0.35, 0.009, 0.55], PAINT.rugEdge);
  box([2.04, 0.018, 1.14], [-0.35, 0.01, 0.55], PAINT.rug);

  // The chair by the window.
  const chair = new THREE.Group();
  chair.position.set(-2.55, 0, 0.75);
  chair.rotation.y = 0.35;
  solids.add(chair);
  soft([0.8, 0.2, 0.78], [0, 0.34, 0], PAINT.chair, chair);
  soft([0.66, 0.16, 0.56], [0.05, 0.47, 0], PAINT.chair, chair);
  soft([0.2, 0.78, 0.78], [-0.34, 0.68, 0], PAINT.chair, chair, 0.09);
  for (const z of [-0.37, 0.37])
    soft([0.74, 0.34, 0.16], [0, 0.5, z], PAINT.chair, chair, 0.07);
  for (const x of [-0.3, 0.3])
    for (const z of [-0.3, 0.3])
      rod(0.02, 0.24, [x, 0.12, z], PAINT.darkWood, chair, 0.028);

  // A side table with the radio on it.
  rod(0.27, 0.03, [-2.75, 0.55, -0.25], PAINT.wood);
  rod(0.03, 0.54, [-2.75, 0.27, -0.25], PAINT.darkWood);
  rod(0.17, 0.02, [-2.75, 0.01, -0.25], PAINT.darkWood);
  soft([0.18, 0.2, 0.34], [-2.77, 0.67, -0.25], PAINT.darkWood, solids, 0.03);
  box([0.01, 0.13, 0.16], [-2.676, 0.67, -0.32], PAINT.rugEdge);
  rod(0.03, 0.02, [-2.67, 0.67, -0.15], PAINT.cloth).rotation.z = side;

  // The long sideboard, with frames above it.
  box([1.9, 0.58, 0.44], [-0.75, 0.45, back + 0.26], PAINT.wood);
  for (const x of [-1.37, -0.75, -0.13]) {
    box([0.58, 0.46, 0.02], [x, 0.45, back + 0.49], PAINT.darkWood);
    rod(0.014, 0.03, [x + 0.2, 0.5, back + 0.51], PAINT.rugEdge).rotation.x =
      side;
  }
  for (const x of [-1.6, 0.1])
    for (const z of [0.12, 0.42])
      rod(0.018, 0.17, [x, 0.085, back + z], PAINT.darkWood);
  rod(0.07, 0.24, [-1.45, 0.86, back + 0.26], PAINT.rug, solids, 0.05);
  soft([0.3, 0.05, 0.2], [-0.25, 0.77, back + 0.28], PAINT.rug, solids, 0.01);
  soft(
    [0.27, 0.04, 0.18],
    [-0.27, 0.815, back + 0.28],
    PAINT.chair,
    solids,
    0.01,
  );
  const pictures: [number, number, number, number, string][] = [
    [-1.3, 1.62, 0.5, 0.64, PAINT.rug],
    [-0.68, 1.72, 0.4, 0.32, PAINT.chair],
    [-0.68, 1.36, 0.4, 0.28, PAINT.cloth],
    [-0.1, 1.6, 0.44, 0.56, PAINT.floor],
  ];
  for (const [x, y, pw, ph, color] of pictures) {
    box([pw, ph, 0.03], [x, y, back + 0.02], PAINT.darkWood);
    box([pw - 0.05, ph - 0.05, 0.01], [x, y, back + 0.035], PAINT.trim);
    box([pw - 0.17, ph - 0.17, 0.01], [x, y, back + 0.04], color);
  }

  // The table, four chairs and the lamp over it.
  const table = new THREE.Group();
  table.position.set(1.35, 0, -0.95);
  solids.add(table);
  soft([1.6, 0.05, 0.9], [0, 0.74, 0], PAINT.wood, table, 0.02);
  for (const x of [-0.7, 0.7])
    for (const z of [-0.36, 0.36])
      rod(0.025, 0.72, [x, 0.36, z], PAINT.darkWood, table, 0.035);
  rod(0.09, 0.07, [0.1, 0.8, 0.02], PAINT.cloth, table, 0.15);
  box([0.21, 0.008, 0.3], [-0.45, 0.77, 0.1], PAINT.cloth, table);
  const seats: [number, number, number][] = [
    [-0.4, -0.68, 0],
    [0.4, -0.68, 0],
    [-0.45, 0.78, Math.PI - 0.25],
    [1.12, 0.05, -side - 0.15],
  ];
  for (const [x, z, turn] of seats) {
    const seat = new THREE.Group();
    seat.position.set(x, 0, z);
    seat.rotation.y = turn;
    table.add(seat);
    soft([0.42, 0.04, 0.42], [0, 0.45, 0], PAINT.wood, seat, 0.015);
    for (const lx of [-0.18, 0.18]) {
      rod(0.016, 0.44, [lx, 0.22, 0.18], PAINT.darkWood, seat);
      rod(0.016, 0.9, [lx, 0.45, -0.19], PAINT.darkWood, seat);
    }
    for (const y of [0.66, 0.82])
      soft([0.4, 0.09, 0.025], [0, y, -0.19], PAINT.wood, seat, 0.01);
  }
  rod(0.006, 0.95, [0, h - 0.475, 0], PAINT.metal, table);
  const lampshade = rod(0.24, 0.2, [0, h - 1, 0], PAINT.cloth, table, 0.09);
  lampshade.castShadow = false;

  // Daylight from the window, and enough bounce to see the rest.
  const sun = new THREE.DirectionalLight("#ffedcb", 6.5);
  sun.position.set(-7, 4.4, 2.2);
  sun.target.position.set(0, 0, -0.35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -5;
  sun.shadow.camera.right = sun.shadow.camera.top = 5;
  sun.shadow.camera.far = 16;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  const bounce = new THREE.HemisphereLight("#f4f7f4", "#b9a48c", 2.6);
  const fill = new THREE.DirectionalLight("#fff4e2", 1.5);
  fill.position.set(0.6, 2.4, 6);
  group.add(sun, sun.target, bounce, fill);

  return {
    group,
    /** The nearest visible surface under a ray. */
    surfaceAt(ray: THREE.Raycaster) {
      return ray.intersectObject(solids)[0]?.point;
    },
    dispose() {
      for (const item of disposables) item.dispose();
      for (const material of materials.values()) material.dispose();
      sun.dispose();
    },
  };
}

/** Narrow boards with staggered ends. Fixed numbers, so every visit looks the same. */
function drawBoards() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const context = canvas.getContext("2d");
  if (context) {
    const rows = 32,
      height = canvas.height / rows;
    const base = new THREE.Color(PAINT.floor),
      tone = new THREE.Color();
    for (let row = 0; row < rows; row++)
      for (let i = -1; i < 4; i++) {
        const seed = ((row * 73 + i * 151 + 200) % 97) / 97;
        tone.copy(base).offsetHSL(0, 0, (seed - 0.5) * 0.07);
        const x = i * 300 + ((row * 137) % 300);
        context.fillStyle = `#${tone.getHexString()}`;
        context.fillRect(x, row * height, 300, height);
        context.fillStyle = "rgba(40, 22, 12, 0.35)";
        context.fillRect(x, row * height, 1.5, height);
        context.fillRect(x, row * height, 300, 1.5);
      }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A soft round shadow, dark in the middle and clear at the edge. */
function drawShade() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  if (context) {
    const fade = context.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, "rgba(30, 16, 8, 0.6)");
    fade.addColorStop(0.55, "rgba(30, 16, 8, 0.36)");
    fade.addColorStop(1, "rgba(30, 16, 8, 0)");
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
  }
  return new THREE.CanvasTexture(canvas);
}
