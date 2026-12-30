import type * as THREE from "three";

/** From sharpest to fastest: most pixels per point, and how much of each splat. */
const STEPS = [
  { pixels: 1.5, reach: Math.sqrt(8) },
  { pixels: 1.25, reach: Math.sqrt(6) },
  { pixels: 1, reach: Math.sqrt(5) },
  { pixels: 0.75, reach: Math.sqrt(5) },
];
/** Slower than 30 frames a second feels like dragging the room through mud. */
const SLOW_MS = 1000 / 30;
/** Frames in a row before judging, so one hiccup changes nothing. */
const ENOUGH = 24;

/** Drawing without a graphics chip. Nothing but the fastest step will do. */
const SOFTWARE = /swiftshader|llvmpipe|software|basic render/i;

export function graphicsName(renderer: THREE.WebGLRenderer) {
  const gl = renderer.getContext();
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  return String(
    gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
  );
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/**
 * Lowers quality while a device cannot keep up. It never raises it again within
 * a scene, because going back and forth is worse to look at than either.
 */
export function createQuality(
  graphics: string,
  apply: (step: (typeof STEPS)[number]) => void,
) {
  const first = SOFTWARE.test(graphics) ? STEPS.length - 1 : 0;
  let step = first;
  let recent: number[] = [];
  const set = (next: number) => {
    recent = [];
    if (next === step) return;
    step = next;
    apply(STEPS[step]);
  };
  return {
    get step() {
      return step;
    },
    get current() {
      return STEPS[step];
    },
    /** Call with the time between two frames that were both drawn. */
    drawn(ms: number) {
      recent.push(ms);
      if (recent.length < ENOUGH) return;
      if (median(recent) > SLOW_MS && step < STEPS.length - 1) set(step + 1);
      else recent = [];
    },
    /** Another scene may be lighter. */
    restart: () => set(first),
  };
}
