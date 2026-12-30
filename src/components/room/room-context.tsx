"use client";
import { createContext, useContext, type ReactNode } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { SceneControls } from "@/scene/use-scene";

export type RoomChoice = {
  workspaceId?: Id<"workspaces">;
  versionId?: Id<"worldVersions">;
};
/** One panel opens at a time. */
export type OpenPanel = "find" | "scenes" | "people" | null;
type RoomState = SceneControls & {
  panel: OpenPanel;
  openPanel: (panel: OpenPanel) => void;
  /** What the person picked. Empty means their default room and its opening version. */
  choice: RoomChoice;
  choose: (choice: RoomChoice) => void;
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
  const { isAuthenticated } = useConvexAuth();
  const rooms = useRooms();
  const { workspaceId } = choice;
  const lost =
    !!workspaceId &&
    !!rooms &&
    !rooms.some((room) => room.workspaceId === workspaceId);
  const room = useQuery(
    api.memories.room,
    isAuthenticated && (rooms || !workspaceId)
      ? { workspaceId: lost ? undefined : workspaceId }
      : "skip",
  );
  return room && choice.versionId && !lost
    ? { ...room, versionId: choice.versionId }
    : room;
}
