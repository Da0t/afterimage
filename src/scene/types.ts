/** A spot in the room and the camera that looks at it. Every vector is [x, y, z]. */
export type Viewpoint = {
  position: number[];
  camera: number[];
  target: number[];
};
/** A memory as the room needs it: where it is, and the words on its label. */
export type SceneMarker = Viewpoint & {
  id: string;
  text: string;
  memoryDate: string;
};

/** The model room, a sparse point file or a splat file. */
export type SceneMode = "study" | "points" | "local";

export type SceneListener = {
  onMode: (mode: SceneMode) => void;
  onStatus: (status: string) => void;
  /** An empty string clears the error. */
  onError: (message: string) => void;
};

/** Everything the interface may ask of the scene. Three.js stays behind it. */
export type SceneEngine = {
  setMarkers: (markers: SceneMarker[]) => void;
  /** Gives one label the first claim on space. An empty string clears it. */
  select: (id: string) => void;
  /** While placing, one click on the room picks the spot for a new memory. */
  setPlacing: (placing: boolean) => void;
  showStudy: () => void;
  /** Opens a checked local file. Problems go to the listener, never to the caller. */
  open: (file: File) => Promise<void>;
  /** Null when the open scene cannot hold memories. */
  capture: () => Viewpoint | null;
  /** Walks to a saved view. Jumps there when the person prefers less motion. */
  focus: (view: Viewpoint) => void;
  reset: () => void;
  dispose: () => void;
};
