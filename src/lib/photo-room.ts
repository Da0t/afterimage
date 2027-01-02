/**
 * One photo becomes a room, entirely in this browser. Nothing is uploaded.
 *
 * Depth Anything V2 Small (Apache-2.0, quantized ONNX from onnx-community)
 * estimates how far each part of the photo is. Every pixel of a grid becomes a
 * small splat at that distance, and the result is written as an SPZ file so the
 * normal viewer and "Keep it in the room" work unchanged. Object edges are left
 * as gaps rather than stretched, so unseen space stays dark.
 *
 * Mirrors scripts/photo_to_room.py, which does the same on the local builder.
 */
import { fadeLevels, findBorders, restoreFade } from "./old-print";

const MODEL_URL =
  "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_quantized.onnx";
const RUNTIME_VERSION = "1.31.1";
const MODEL_INPUT = 518;
const NEAR = 0.8, FAR = 7.0;
const DEFAULT_FOV = 60;
const EDGE_JUMP = 0.06;
const SH_C0 = 0.28209479177387814;

export type PhotoRoomStage = "model" | "depth" | "room";
export const stageText: Record<PhotoRoomStage, string> = {
  model: "Getting ready (first time only, about 27 MB)…",
  depth: "Working out how far everything is…",
  room: "Building your room…",
};

let session: Promise<import("onnxruntime-web").InferenceSession> | null = null;
async function depthModel() {
  session ??= (async () => {
    const ort = await import("onnxruntime-web/wasm");
    ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${RUNTIME_VERSION}/dist/`;
    // Working out depth takes seconds; in a worker, the page can still say how far it is.
    ort.env.wasm.proxy = true;
    const cache = "caches" in globalThis ? await caches.open("afterimage-models").catch(() => null) : null;
    let response = await cache?.match(MODEL_URL);
    if (!response) {
      response = await fetch(MODEL_URL);
      if (!response.ok) throw new Error("The depth model could not be downloaded. Check your connection and try again.");
      await cache?.put(MODEL_URL, response.clone()).catch(() => undefined);
    }
    return ort.InferenceSession.create(new Uint8Array(await response.arrayBuffer()), { executionProviders: ["wasm"] });
  })();
  try { return await session; } catch (error) { session = null; throw error; }
}

/**
 * Starts getting the depth model while someone is still choosing a photo, so
 * the room is ready sooner. A failure here is left for the real build to report.
 */
export function getReady() {
  const saving = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (!saving) depthModel().catch(() => undefined);
}

function pixelsOf(image: ImageBitmap, width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

/** Relative inverse depth: larger values are closer. */
async function estimateDepth(image: ImageBitmap) {
  const ort = await import("onnxruntime-web/wasm");
  const model = await depthModel();
  const scale = MODEL_INPUT / Math.min(image.width, image.height);
  const w = Math.max(14, Math.round((image.width * scale) / 14) * 14);
  const h = Math.max(14, Math.round((image.height * scale) / 14) * 14);
  const rgba = pixelsOf(image, w, h);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  const input = new Float32Array(3 * w * h);
  for (let i = 0; i < w * h; i++)
    for (let c = 0; c < 3; c++) input[c * w * h + i] = (rgba[i * 4 + c] / 255 - mean[c]) / std[c];
  const outputs = await model.run({ [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, h, w]) });
  return { data: outputs[model.outputNames[0]].data as Float32Array, w, h };
}

function percentile(values: Float32Array, share: number) {
  const step = Math.max(1, Math.floor(values.length / 20000));
  const sample: number[] = [];
  for (let i = 0; i < values.length; i += step) sample.push(values[i]);
  sample.sort((a, b) => a - b);
  return sample[Math.min(sample.length - 1, Math.floor(share * sample.length))];
}

/** Metres for each model pixel, mapped onto NEAR..FAR as in photo_to_room.py. */
export function toMetres(disparity: Float32Array) {
  const low = percentile(disparity, 0.02), high = percentile(disparity, 0.98);
  const out = new Float32Array(disparity.length);
  for (let i = 0; i < disparity.length; i++) {
    const share = Math.min(1, Math.max(0, (disparity[i] - low) / Math.max(high - low, 1e-6)));
    out[i] = 1 / (share * (1 / NEAR - 1 / FAR) + 1 / FAR);
  }
  return out;
}

function sample(depth: Float32Array, w: number, h: number, x: number, y: number) {
  const fx = Math.min(w - 1, Math.max(0, x)), fy = Math.min(h - 1, Math.max(0, y));
  const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const ax = fx - x0, ay = fy - y0;
  const top = depth[y0 * w + x0] * (1 - ax) + depth[y0 * w + x1] * ax;
  const bottom = depth[y1 * w + x0] * (1 - ax) + depth[y1 * w + x1] * ax;
  return top * (1 - ay) + bottom * ay;
}

/** SPZ version 2 without view-dependent color, as write_spz in scripts/reconstruction/splats.py. */
export function spzBytes(p: Float32Array, rgb: Uint8ClampedArray, footprint: Float32Array, n: number) {
  const fraction = 12, header = 16;
  const bytes = new Uint8Array(header + n * (9 + 1 + 3 + 3 + 3));
  const view = new DataView(bytes.buffer);
  view.setUint32(0, 0x5053474e, true); view.setUint32(4, 2, true); view.setUint32(8, n, true);
  bytes[12] = 0; bytes[13] = fraction; bytes[14] = 0; bytes[15] = 0;
  const clamp = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
  let at = header;
  for (let i = 0; i < n * 3; i++) {
    const fixed = Math.round(p[i] * (1 << fraction));
    if (Math.abs(fixed) >= 1 << 23) throw new Error("This photo's room is too large to store.");
    bytes[at++] = fixed & 255; bytes[at++] = (fixed >> 8) & 255; bytes[at++] = (fixed >> 16) & 255;
  }
  const alpha = clamp(255 / (1 + Math.exp(-4)));
  for (let i = 0; i < n; i++) bytes[at++] = alpha;
  for (let i = 0; i < n * 3; i++) bytes[at++] = clamp(((rgb[i] / 255 - 0.5) / SH_C0) * 0.15 * 255 + 127.5);
  for (let i = 0; i < n; i++) {
    const s = clamp((Math.log(footprint[i] * 0.75) + 10) * 16);
    bytes[at++] = s; bytes[at++] = s; bytes[at++] = s;
  }
  for (let i = 0; i < n * 3; i++) bytes[at++] = 128; // no rotation
  return bytes;
}

async function gzip(bytes: Uint8Array) {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Splats for one photo, on a grid whose long edge is `edge` pixels. */
export function photoSplats(rgba: Uint8ClampedArray, gw: number, gh: number, depth: Float32Array, dw: number, dh: number, fov = DEFAULT_FOV) {
  const focal = gw / 2 / Math.tan((fov * Math.PI) / 360);
  const d = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++)
      d[y * gw + x] = sample(depth, dw, dh, ((x + 0.5) / gw) * dw - 0.5, ((y + 0.5) / gh) * dh - 0.5);
  const log = d.map(Math.log);
  const position = new Float32Array(gw * gh * 3), rgb = new Uint8ClampedArray(gw * gh * 3), footprint = new Float32Array(gw * gh);
  let n = 0;
  for (let y = 0; y < gh; y++)
    for (let x = 0; x < gw; x++) {
      const i = y * gw + x, l = log[i];
      // Pixels between a near and a far surface would stretch into a curtain.
      if ((x > 0 && Math.abs(l - log[i - 1]) >= EDGE_JUMP) || (x < gw - 1 && Math.abs(l - log[i + 1]) >= EDGE_JUMP) ||
          (y > 0 && Math.abs(l - log[i - gw]) >= EDGE_JUMP) || (y < gh - 1 && Math.abs(l - log[i + gw]) >= EDGE_JUMP)) continue;
      position[n * 3] = ((x + 0.5 - gw / 2) / focal) * d[i];
      position[n * 3 + 1] = (-(y + 0.5 - gh / 2) / focal) * d[i];
      position[n * 3 + 2] = -d[i];
      rgb[n * 3] = rgba[i * 4]; rgb[n * 3 + 1] = rgba[i * 4 + 1]; rgb[n * 3 + 2] = rgba[i * 4 + 2];
      footprint[n] = d[i] / focal;
      n++;
    }
  const sorted = Float32Array.from(d).sort();
  return { position, rgb, footprint, n, middle: sorted[Math.floor(sorted.length / 2)] };
}

/** Rooms from photos too small to be sharp, so the room can say why. */
export const smallPhotos = new WeakSet<File>();
/** Below this on its longest side, a photo makes a soft room. */
const SHARP_EDGE = 800;

/** What was done to an old print before it became this room, in words. */
export const printNotes = new WeakMap<File, string[]>();

/** The longest side worked on. Depth and the splat grid both use less. */
const WORKING_EDGE = 2048, LOOK_EDGE = 512;

/** Trims a scanned print's border and restores faded color, when it has them. */
async function cleanUpPrint(original: ImageBitmap) {
  const notes: string[] = [];
  const look = Math.min(1, LOOK_EDGE / Math.max(original.width, original.height));
  const lw = Math.max(8, Math.round(original.width * look)), lh = Math.max(8, Math.round(original.height * look));
  const b = findBorders(pixelsOf(original, lw, lh), lw, lh);
  const sx = Math.round(b.left / look), sy = Math.round(b.top / look);
  const sw = original.width - sx - Math.round(b.right / look), sh = original.height - sy - Math.round(b.bottom / look);
  if (b.top + b.bottom + b.left + b.right > 0) notes.push("trimmed the border");
  const fit = Math.min(1, WORKING_EDGE / Math.max(sw, sh));
  const w = Math.round(sw * fit), h = Math.round(sh * fit);
  const canvas = new OffscreenCanvas(w, h);
  const context = canvas.getContext("2d")!;
  context.drawImage(original, sx, sy, sw, sh, 0, 0, w, h);
  const pixels = context.getImageData(0, 0, w, h);
  const levels = fadeLevels(pixels.data);
  if (levels) {
    restoreFade(pixels.data, levels);
    context.putImageData(pixels, 0, 0);
    notes.push("brought back faded color");
  }
  return { image: await createImageBitmap(canvas), notes };
}

/** Turns a photo file into the room.spz and view.json the viewer opens. */
export async function photoToRoom(photo: File, onStage: (stage: PhotoRoomStage) => void) {
  let original: ImageBitmap;
  try { original = await createImageBitmap(photo, { imageOrientation: "from-image" }); }
  catch { throw new Error("This browser cannot read that file. Choose a JPG or PNG photo."); }
  let image: ImageBitmap, notes: string[];
  try { ({ image, notes } = await cleanUpPrint(original)); } finally { original.close(); }
  try {
    onStage("model");
    await depthModel();
    onStage("depth");
    const depth = await estimateDepth(image);
    onStage("room");
    const metres = toMetres(depth.data);
    // Smaller screens get a lighter room that still draws smoothly.
    const edge = matchMedia("(max-width: 800px)").matches ? 640 : 900;
    const scale = edge / Math.max(image.width, image.height);
    const gw = Math.max(2, Math.round(image.width * scale)), gh = Math.max(2, Math.round(image.height * scale));
    const splats = photoSplats(pixelsOf(image, gw, gh), gw, gh, metres, depth.w, depth.h);
    const spz = await gzip(spzBytes(splats.position, splats.rgb, splats.footprint, splats.n));
    const name = photo.name.replace(/\.[^.]+$/, "") || "photo";
    const scene = new File([spz as BlobPart], `${name} in 3D.spz`, { type: "application/octet-stream" });
    // Start where the photo was taken, looking into the room, and turn only a little from there.
    const view = new File([JSON.stringify({ camera: [0, 0, +(0.05 * splats.middle).toFixed(4)], target: [0, 0, -(+splats.middle.toFixed(4))], orbit: 0.25 })],
      "view.json", { type: "application/json" });
    if (notes.length) printNotes.set(scene, notes);
    if (Math.max(image.width, image.height) < SHARP_EDGE) smallPhotos.add(scene);
    return [scene, view];
  } finally { image.close(); }
}
