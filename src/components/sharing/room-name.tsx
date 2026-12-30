"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Room } from "./rooms";
import { reason } from "./words";

/** The name of the open room. Its owner can change it. */
export default function RoomName({ room }: { room: Room }) {
  const rename = useMutation(api.workspaces.rename);
  const [name, setName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  if (name === null)
    return (
      <section>
        <div className="person">
          <h3>{room.name}</h3>
          {room.role === "owner" && (
            <button className="quiet" onClick={() => setName(room.name)}>
              Rename
            </button>
          )}
        </div>
      </section>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setProblem("");
        try {
          await rename({ workspaceId: room.workspaceId, name });
          setName(null);
        } catch (error) {
          setProblem(reason(error, "Could not rename the room. Try again."));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label>
        Name of this room
        <input
          autoFocus
          required
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <div className="actions">
        <button disabled={busy || !name.trim()}>Save</button>
        <button
          type="button"
          className="quiet"
          disabled={busy}
          onClick={() => {
            setProblem("");
            setName(null);
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
