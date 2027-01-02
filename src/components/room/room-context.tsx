"use client";
import { createContext, useContext, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { OpenOptions } from "@/scene/types";
import type { SceneControls } from "@/scene/use-scene";
import type { PhotoRooms } from "./photo-rooms";
import type { Visitor } from "../visitor/use-visitor";

export type RoomChoice = {
  workspaceId?: Id<"workspaces">;
  versionId?: Id<"worldVersions">;
};
/** The room at one time: its scene, its date and what this person may do with it. */
export type Version = FunctionReturnType<typeof api.worlds.versions>[number];
/** One panel opens at a time. */
export type OpenPanel =
  "find" | "scenes" | "people" | "memory" | "changes" | null;
/**
 * The version whose scene is on screen. "opening" hides the picture, so a scene
 * is never shown with the memories of another time. "photo" is a photo in place
 * of a scene that cannot open. Null without a room.
 */
export type Shown = Id<"worldVersions"> | "opening" | "photo" | null;
type RoomState = SceneControls & {
  panel: OpenPanel;
  openPanel: (panel: OpenPanel) => void;
  /** What the person picked. Empty means their default room and its opening version. */
  choice: RoomChoice;
  choose: (choice: RoomChoice) => void;
  /** A file someone is only looking at. It covers the room until it is closed. */
  file: File | null;
  /** Opens a scene file, its view.json, or both. Resolves to whether a scene opened. */
  openFiles: (files: File[], options?: OpenOptions) => Promise<boolean>;
  closeFile: () => void;
  /** Rooms made from photos in this browser, each at its own time. */
  photoRooms: PhotoRooms;
  /** What someone wrote before signing in, kept in this browser. */
  visitor: Visitor;
  shown: Shown;
  setShown: (shown: Shown) => void;
  /**
   * A room from a photo is on its way from the lounge: being built, opened or
   * drawn. The lounge stays on screen meanwhile, so it must not pass for it.
   */
  arriving: boolean;
  /** The header corner where the memories panel puts signing in and out. */
  account: HTMLElement | null;
};

const RoomContext = createContext<RoomState | null>(null);
export function RoomProvider({
  value,
  children,
}: {
  value: RoomState;
  children: ReactNode;
}) {
  return <RoomContext.Provider value={value}>{children}</RoomContext.Provider>;
}

/** The scene controls and the current choice. Works without a backend. */
export function useRoomState() {
  const state = useContext(RoomContext);
  if (!state) throw new Error("useRoomState needs a RoomProvider");
  return state;
}

/** Every room this person can open, default first. Undefined while loading. */
export function useRooms() {
  const { isAuthenticated } = useConvexAuth();
  return useQuery(api.workspaces.mine, isAuthenticated ? {} : "skip");
}

/**
 * The open room: undefined while loading, null when there is none. Needs the
 * backend. When access to the chosen room ends, the default room opens instead.
 */
export function useRoom() {
  const { choice } = useRoomState();
  const room = useDefaultRoom();
  const versions = useVersions();
  if (!room) return room;
  if (!versions) return undefined;
  // A chosen version can be removed by someone else at any time.
  const chosen = versions.find(({ _id }) => _id === choice.versionId);
  return chosen ? { ...room, versionId: chosen._id } : room;
}

function useDefaultRoom() {
  const { choice } = useRoomState();
  const { isAuthenticated } = useConvexAuth();
  const rooms = useRooms();
  const { workspaceId } = choice;
  const lost =
    !!workspaceId &&
    !!rooms &&
    !rooms.some((room) => room.workspaceId === workspaceId);
  return useQuery(
    api.memories.room,
    isAuthenticated && (rooms || !workspaceId)
      ? { workspaceId: lost ? undefined : workspaceId }
      : "skip",
  );
}

/** Every version of the open room. Has the same needs as useRoom. */
export function useVersions() {
  const room = useDefaultRoom();
  return useQuery(
    api.worlds.versions,
    room ? { workspaceId: room.workspaceId } : "skip",
  );
}
