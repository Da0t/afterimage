import type { SceneMarker } from "@/scene/types";

/**
 * Invented memories for visitors who have no room yet. The interface always
 * calls them examples. The second and third disagree on purpose: the app keeps
 * both sides of a family argument.
 */
export const examples: SceneMarker[] = [
  {
    id: "example-chair",
    text: "Grandma shelled peas in this chair with the radio on. Nobody else was allowed to sit in it.",
    memoryDate: "Around 1994",
    position: [-2.5, 0.95, 0.75],
    camera: [-0.35, 1.45, 1.75],
    target: [-2.5, 0.8, 0.6],
  },
  {
    id: "example-tree",
    text: "The tree always went in this corner. Dad cut the top off every year because he never measured the ceiling.",
    memoryDate: "Christmas 1998",
    position: [-2.75, 0.05, -2.25],
    camera: [-0.5, 1.55, 0.35],
    target: [-2.6, 0.75, -2.2],
  },
  {
    id: "example-tree-other",
    text: "He did measure it, once. The tree was still too tall, so he said the ceiling had moved.",
    memoryDate: "Christmas 1999",
    position: [-2.3, 2.75, -2.7],
    camera: [-0.3, 1.2, 0.5],
    target: [-2.3, 1.9, -2.6],
  },
  {
    id: "example-table",
    text: "Homework at this end, bills at the other. If the lamp was still on, you did not ask for money.",
    memoryDate: "Winter 2001",
    position: [0.9, 0.78, -0.85],
    camera: [-0.35, 1.6, 1.15],
    target: [1.25, 0.85, -0.95],
  },
  {
    id: "example-door",
    text: "We marked our heights on this door frame until the summer we moved out. The last mark is mine.",
    memoryDate: "Summer 2003",
    position: [1.96, 1.46, -2.92],
    camera: [3, 1.55, -0.3],
    target: [1.9, 1.2, -2.95],
  },
];
