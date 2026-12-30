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
export type OpenPanel = "find" | "scenes" | null;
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

/**
 * The open room: undefined while loading, null when there is none. Needs the
 * backend, and throws when access was lost, so call it inside a PanelBoundary.
 */
export function useRoom() {
  const { choice } = useRoomState();
  const { isAuthenticated } = useConvexAuth();
  const room = useQuery(
    api.memories.room,
    isAuthenticated ? { workspaceId: choice.workspaceId } : "skip",
  );
  return room && choice.versionId
    ? { ...room, versionId: choice.versionId }
    : room;
}
