/** What the engine says while a scene is opening, until it is first drawn. */
export const LOADING_SCENE = "Loading the scene…";
/** A camera and the point it looks at. Every vector is [x, y, z]. */
export type Pose = {
  camera: number[];
  target: number[];
  /**
   * How far, in radians, the view may turn from this one. Set for a room made
   * from one photo, which falls apart when seen from the side.
   */
  orbit?: number;
};
/** A spot in the room and the camera that looks at it. */
export type Viewpoint = Pose & { position: number[] };
/** A memory as the room needs it: where it is, and the words on its label. */
export type SceneMarker = Viewpoint & {
  id: string;
  text: string;
  memoryDate: string;
};

/**
 * How a scene stands. Store it with the scene: positions of memories only mean
 * something under the transform they were saved with.
 */
export type Arrangement = {
  startView: Pose;
  /** Sixteen numbers, column by column. Turns, scales and moves the file. */
  transform: number[];
};

export type OpenOptions = {
  /** Used exactly. Without a transform the viewer levels and frames the scene. */
  arrangement?: Partial<Arrangement>;
  /** Address of a source photo, shown if the 3D scene cannot open. */
  photo?: string;
  /** Fades from the picture on screen into this one, as between two years. */
  blend?: boolean;
  /** The scene is stored in the room, not just looked at. Sets the mode. */
  saved?: boolean;
};

/** The built-in room, a stored scene, a sparse point file or a splat file. */
export type SceneMode = "study" | "saved" | "points" | "local";

export type RoomStatus = "loading" | "ready" | "failed";

/** What this device managed, for checking real phones and computers. */
export type SceneStats = {
  /** From asking for the scene to seeing it. Null before that. */
  loadMs: number | null;
  /** While the view moves. Null until it has moved for a moment. */
  framesPerSecond: number | null;
  /** 0 is the sharpest. */
  qualityStep: number;
  pixelRatio: number;
  /** Splats or points in the open scene. */
  count: number;
  graphics: string;
};

export type SceneListener = {
  /** How far the built-in room has loaded. */
  onRoom: (status: RoomStatus) => void;
  onMode: (mode: SceneMode) => void;
  onStatus: (status: string) => void;
  /** An empty string clears the error. */
  onError: (message: string) => void;
  /** A photo to show in place of the scene. An empty string shows the scene. */
  onPhoto: (address: string) => void;
  /** The person changed how the open file stands. */
  onArrange: (arrangement: Arrangement) => void;
  /** A click made the floor level, or says why it could not. */
  onLeveled: (problem: string) => void;
  /** The browser took the graphics away. The engine is of no more use. */
  onLost: () => void;
};

/** Everything the interface may ask of the scene. Three.js stays behind it. */
export type SceneEngine = {
  setMarkers: (markers: SceneMarker[]) => void;
  /** Loads the built-in room again after it failed. */
  retryRoom: () => void;
  /** Lights one memory's spot and gives its label first claim on space. An empty string clears it. */
  select: (id: string) => void;
  /** While placing, one click on the room picks the spot for a new memory. */
  setPlacing: (placing: boolean) => void;
  /** Moves the spot in view away from the camera, or closer when negative. */
  moveSpot: (steps: number) => void;
  showStudy: () => void;
  /** Opens a checked file. Problems go to the listener. Resolves to whether it opened. */
  open: (file: File, options?: OpenOptions) => Promise<boolean>;
  /** The spot in view, in any open scene. */
  capture: () => Viewpoint;
  /** Null while the built-in room is showing. */
  arrangement: () => Arrangement | null;
  /** Makes a view the start view: the given one, or else the current one. */
  setStartView: (view?: Pose) => void;
  setArrangement: (arrangement: Arrangement) => void;
  /** Turns an upside down file over. */
  turnOver: () => void;
  /**
   * For a room from one photo: looks from the start view turned by these
   * fractions of its turning limit, each from -1 to 1. False for other scenes.
   */
  lean: (sideways: number, upwards: number) => boolean;
  /** While leveling, one click on the floor makes that surface level. */
  setLeveling: (leveling: boolean) => void;
  /** Walks to a saved view. Jumps there when the person prefers less motion. */
  focus: (view: Pose) => void;
  reset: () => void;
  stats: () => SceneStats;
  dispose: () => void;
};
