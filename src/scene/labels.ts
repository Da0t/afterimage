import * as THREE from "three";
import type { SceneMarker } from "./types";

/** Space kept between two labels, and between a label and its spot, in pixels. */
const GAP = 8;
const STEM = 24;

type Rect = [left: number, top: number, right: number, bottom: number];
const overlaps = (a: Rect, b: Rect) =>
  a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

/**
 * Keeps the labels in `overlay` on their spots in the room. Each label is a real
 * element with a `data-spot` id, so it can be focused and read aloud. When two
 * would collide, the nearer keeps its words and the other shows only its mark.
 * Labels stay clear of anything on the page marked `data-covers`.
 */
export function createLabels(
  overlay: HTMLElement,
  camera: THREE.PerspectiveCamera,
  /** Where the label of an unsaved memory stands. */
  draftSpot: THREE.Vector3,
) {
  let markers = new Map<string, SceneMarker>();
  let selected = "";
  let stale = true;
  const lastView = new THREE.Matrix4();
  const lastSpot = new THREE.Vector3();
  const point = new THREE.Vector3();
  const markStale = () => {
    stale = true;
  };
  const changes = new MutationObserver(markStale);
  changes.observe(overlay, {
    childList: true,
    subtree: true,
    characterData: true,
  });
  void document.fonts?.ready.then(markStale);

  function place() {
    const width = overlay.clientWidth,
      height = overlay.clientHeight;
    const seen: {
      element: HTMLElement;
      label: HTMLElement;
      x: number;
      y: number;
      w: number;
      h: number;
      rank: number;
    }[] = [];
    // Read every size first, then write, so the browser lays out once.
    for (const element of overlay.children as Iterable<Element>) {
      if (!(element instanceof HTMLElement)) continue;
      const id = element.dataset.spot ?? "";
      const marker = markers.get(id);
      if (id === "draft") point.copy(draftSpot);
      else if (marker) point.fromArray(marker.position);
      else {
        element.dataset.view = "off";
        continue;
      }
      const distance = point.distanceTo(camera.position);
      point.project(camera);
      const x = ((point.x + 1) / 2) * width,
        y = ((1 - point.y) / 2) * height;
      if (point.z > 1 || x < 0 || x > width || y < 0 || y > height) {
        element.dataset.view = "off";
        continue;
      }
      const label = element.firstElementChild as HTMLElement;
      seen.push({
        element,
        label,
        x,
        y,
        w: label.offsetWidth,
        h: label.offsetHeight,
        rank: id === "draft" ? -2 : id === selected ? -1 : distance,
      });
    }
    const origin = overlay.getBoundingClientRect();
    const covers = [
      ...document.querySelectorAll<HTMLElement>("[data-covers]"),
    ].map((element): Rect => {
      const r = element.getBoundingClientRect();
      return [
        r.left - origin.left,
        r.top - origin.top,
        r.right - origin.left,
        r.bottom - origin.top,
      ];
    });
    seen.sort((a, b) => a.rank - b.rank);
    // Every mark claims its own spot before any label is laid over it.
    const marks = seen.map(({ x, y }): Rect => [x - 8, y - 8, x + 8, y + 8]);
    const taken: Rect[] = [...covers];
    seen.forEach(({ element, label, x, y, w, h, rank }, i) => {
      // A dot shining through a sentence reads as a stain. Hide it.
      if (rank >= 0 && covers.some((cover) => overlaps(marks[i], cover))) {
        element.dataset.view = "off";
        return;
      }
      const below = y - STEM - h < GAP;
      const top = below ? y + STEM : y - STEM - h;
      // Words may hang to either side of their spot, whichever is clear.
      const choices = [x - 16, x - w + 16, x - w / 2].map((start) => {
        const left = Math.min(Math.max(start, GAP), width - w - GAP);
        const rect: Rect = [
          left - GAP,
          top - GAP,
          left + w + GAP,
          top + h + GAP,
        ];
        return { left, rect };
      });
      const clear = choices.find(
        ({ rect }) =>
          !taken.some((other) => overlaps(rect, other)) &&
          !marks.some((mark, j) => j !== i && overlaps(rect, mark)),
      );
      const free = rank < 0 || !!clear;
      const { left, rect } = clear ?? choices[0];
      if (free) taken.push(rect);
      element.dataset.view = free ? "full" : "mark";
      element.dataset.below = String(below);
      element.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      label.style.left = `${(left - x).toFixed(1)}px`;
    });
  }

  return {
    markStale,
    setMarkers(items: SceneMarker[]) {
      markers = new Map(items.map((item) => [item.id, item]));
      stale = true;
    },
    select(id: string) {
      selected = id;
      stale = true;
    },
    /** Call after the camera moves. Does nothing while the view is still. */
    update() {
      if (
        !stale &&
        lastView.equals(camera.matrixWorldInverse) &&
        lastSpot.equals(draftSpot)
      )
        return;
      stale = false;
      lastView.copy(camera.matrixWorldInverse);
      lastSpot.copy(draftSpot);
      place();
    },
    dispose() {
      changes.disconnect();
    },
  };
}
