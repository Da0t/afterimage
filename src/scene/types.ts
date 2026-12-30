/** A spot in the room and the camera that looks at it. Every vector is [x, y, z]. */
export type Viewpoint = {
  position: number[];
  camera: number[];
  target: number[];
};
export type SceneMarker = Viewpoint & { id: string };

/** The synthetic study, a sparse point file or a splat file. */
export type SceneMode = "study" | "points" | "local";

export type SceneListener = {
  onMode: (mode: SceneMode) => void;
  onStatus: (status: string) => void;
  /** An empty string clears the error. */
  onError: (message: string) => void;
  onSelectMarker: (id: string) => void;
};

/** Everything the interface may ask of the scene. Three.js stays behind it. */
export type SceneEngine = {
  setMarkers: (markers: SceneMarker[]) => void;
  /** Enlarges one marker. An empty string clears it. */
  select: (id: string) => void;
  showStudy: () => void;
  /** Opens a checked local file. Problems go to the listener, never to the caller. */
  open: (file: File) => Promise<void>;
  /** Null when the open scene cannot hold memories. */
  capture: () => Viewpoint | null;
  focus: (view: Viewpoint) => void;
  reset: () => void;
  dispose: () => void;
};
