"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { reason, roleWords } from "./words";

export type Room = FunctionReturnType<typeof api.workspaces.mine>[number];

/** Switching rooms, and starting one for people who only have invitations. */
export default function Rooms({
  rooms,
  openId,
  onOpen,
}: {
  rooms: Room[];
  openId: Id<"workspaces">;
  onOpen: (id: Id<"workspaces">) => void;
}) {
  const start = useMutation(api.memories.start);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const ownsOne = rooms.some((room) => room.role === "owner");
  if (ownsOne && rooms.length < 2) return null;
  return (
    <section>
      <h3>Your rooms</h3>
      <ul className="room-list">
        {rooms.map((room) => (
          <li key={room.workspaceId}>
            <button
              aria-pressed={room.workspaceId === openId}
              onClick={() => {
                if (room.workspaceId !== openId) onOpen(room.workspaceId);
              }}
            >
              {room.name}
              <span className="hint">{roleWords[room.role]}</span>
            </button>
          </li>
        ))}
      </ul>
      {!ownsOne && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setProblem("");
            try {
              onOpen((await start()).workspaceId);
            } catch (error) {
              setProblem(
                reason(error, "Could not create your room. Try again."),
              );
              setBusy(false);
            }
          }}
        >
          {busy ? "Creating…" : "Start a room of my own"}
        </button>
      )}
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
    </section>
  );
}
