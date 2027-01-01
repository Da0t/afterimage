"use client";
import "./sharing.css";
import { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useRooms, useRoomState } from "../room/room-context";
import SidePanel from "../room/side-panel";
import Invite from "./invite";
import { keepLastRoom, lastRoom } from "./last-room";
import Members from "./members";
import RoomName from "./room-name";
import Rooms from "./rooms";
import ShareView from "./share-view";

/** The header button and panel for who is in the room, and which room is open. */
export default function Sharing() {
  const { user, signOut } = useAuth();
  const rooms = useRooms();
  const { choice, choose, account, panel, openPanel, select, reset } =
    useRoomState();
  const leave = useMutation(api.members.leave);
  const [leaving, setLeaving] = useState(false);
  const userId = user?.id;

  // Before the first paint, so the default room does not flash by.
  useLayoutEffect(() => {
    const last = userId && lastRoom(userId);
    if (last) choose({ workspaceId: last });
  }, [userId, choose]);

  const open =
    rooms?.find((room) => room.workspaceId === choice.workspaceId) ??
    rooms?.[0];
  const [seen, setSeen] = useState(open);
  const lost =
    !!seen &&
    !!rooms &&
    !rooms.some((room) => room.workspaceId === seen.workspaceId);
  if (open && !lost && open !== seen) setSeen(open);

  function show(workspaceId: Id<"workspaces"> | null) {
    if (userId) keepLastRoom(userId, workspaceId);
    choose(workspaceId ? { workspaceId } : {});
    select("");
    reset();
  }
  const page = account?.closest("main");
  if (!page || !rooms) return null;
  return (
    <>
      {lost &&
        !leaving &&
        createPortal(
          <p role="status" className="room-note lost-room" data-covers>
            You no longer have access to {seen.name}.
            <button
              onClick={() => {
                setSeen(undefined);
                show(null);
              }}
            >
              OK
            </button>
          </p>,
          page,
        )}
      {open && (
        <>
          <button
            className="quiet people-button"
            aria-label={`People in ${open.name}`}
            aria-expanded={panel === "people"}
            aria-controls="people"
            onClick={() => openPanel(panel === "people" ? null : "people")}
          >
            People <span>in {open.name}</span>
          </button>
          {createPortal(
            <SidePanel name="people" title="People">
              <div className="sharing" key={open.workspaceId}>
                <RoomName room={open} />
                <Members
                  room={open}
                  onLeave={async () => {
                    setLeaving(true);
                    try {
                      await leave({ workspaceId: open.workspaceId });
                      setSeen(undefined);
                      show(null);
                    } finally {
                      setLeaving(false);
                    }
                  }}
                />
                {open.role === "owner" && (
                  <>
                    <Invite workspaceId={open.workspaceId} />
                    <ShareView workspaceId={open.workspaceId} />
                  </>
                )}
                <Rooms rooms={rooms} openId={open.workspaceId} onOpen={show} />
                <button className="sign-out" onClick={() => void signOut()}>
                  Sign out
                </button>
              </div>
            </SidePanel>,
            page,
          )}
        </>
      )}
    </>
  );
}
