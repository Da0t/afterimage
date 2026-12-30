import type { SceneMarker } from "@/scene/types";

/**
 * Invented memories for visitors who have no room yet. The interface always
 * calls them examples. The two about the poster disagree on purpose: the app
 * keeps both sides of a family argument.
 */
export const examples: (SceneMarker & {
  /** The other example about the same moment. */
  toldBy?: string;
})[] = [
  {
    id: "example-chair",
    text: "Grandma shelled peas in this chair with the radio on. Nobody else was allowed to sit in it.",
    memoryDate: "Around 1994",
    position: [-1.25, 0.62, -1.2],
    camera: [-0.35, 1.35, 0.75],
    target: [-1.15, 0.55, -1.2],
  },
  {
    id: "example-table",
    text: "Homework on this side, bills on that one. If Dad had his glasses on, you did not ask for money.",
    memoryDate: "Winter 1997",
    position: [0, 0.6, -0.28],
    camera: [0.75, 1.45, 1.5],
    target: [0, 0.5, -0.2],
  },
  {
    id: "example-poster",
    text: "The yellow poster covers a hole in the wall. My brother did it with a broom handle.",
    toldBy: "example-poster-other",
    memoryDate: "Summer 2001",
    position: [-0.38, 1.18, -1.66],
    camera: [0.55, 1.45, 1.35],
    target: [-0.25, 1.0, -1.6],
  },
  {
    id: "example-poster-other",
    text: "It was me with the broom. He took the blame and never told anyone.",
    toldBy: "example-poster",
    memoryDate: "Summer 2001",
    position: [-0.12, 0.98, -1.66],
    camera: [-1.0, 1.4, 1.2],
    target: [-0.2, 0.95, -1.6],
  },
  {
    id: "example-plant",
    text: "This plant was knee high the day we carried it home. It has outlived two dogs.",
    memoryDate: "Spring 2008",
    position: [2.15, 1.15, -1.2],
    camera: [0.7, 1.45, 0.9],
    target: [1.95, 0.85, -1.15],
  },
];
