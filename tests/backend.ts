import { convexTest } from "convex-test";
import schema from "../convex/schema";

declare global {
  // Supplied by Vite when the tests run.
  interface ImportMeta {
    glob(patterns: string[]): Record<string, () => Promise<unknown>>;
  }
}

/** A simulated backend holding every function in convex/. New files are found by themselves. */
export function backend() {
  return convexTest(
    schema,
    import.meta.glob(["../convex/**/*.{ts,js}", "!../convex/**/*.d.ts"]),
  );
}

export const viewpoint = {
  position: [0, 0, 0],
  camera: [5, 3, 6],
  target: [0, 0, 0],
};
