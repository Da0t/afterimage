"use client";
import "./memories.css";
import { useEffect, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import { useRoom, useRoomState } from "../room/room-context";
import SemanticSearch from "../semantic-search";
import MemoryForm, { emptyDraft } from "./memory-form";
import MemoryList from "./memory-list";

export default function Memories() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuth();
  const { mode, setMarkers, select, focus } = useRoomState();
  const local = mode !== "study";
  const room = useRoom();
  const notes = useQuery(
    api.memories.list,
    isAuthenticated && room ? room : "skip",
  );
  useEffect(() => {
    setMarkers(
      !local && isAuthenticated
        ? (notes ?? []).map((note) => ({ ...note, id: note._id }))
        : [],
    );
    return () => setMarkers([]);
  }, [notes, local, isAuthenticated, setMarkers]);
  const start = useMutation(api.memories.start);
  const [draft, setDraft] = useState(emptyDraft);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);
  return (
    <section className="memories" aria-label="Room memories">
      <div className="panel-heading">
        <h2>Memories</h2>
        <span>Private room</span>
      </div>
      {isLoading ? (
        <p>Connecting…</p>
      ) : !isAuthenticated ? (
        <>
          <p>Sign in to keep memories in your private room.</p>
          <a href="/sign-in">Sign in</a>
        </>
      ) : (
        <>
          <div className="account">
            <span>Signed in</span>
            <button onClick={() => void signOut()}>Sign out</button>
          </div>
          {local ? (
            <p>
              Open the room study to save memories. Saving to local files is not
              available yet.
            </p>
          ) : room === undefined ? (
            <p>Opening your room…</p>
          ) : !room ? (
            <button
              disabled={starting}
              onClick={async () => {
                setStarting(true);
                try {
                  await start();
                } catch {
                  setMessage("Could not create your room.");
                } finally {
                  setStarting(false);
                }
              }}
            >
              Create private room
            </button>
          ) : (
            <>
              <MemoryForm
                room={room}
                draft={draft}
                onDraft={setDraft}
                onMessage={setMessage}
              />
              <SemanticSearch
                room={room}
                focus={(note) => {
                  select(note._id);
                  focus(note);
                }}
              />
              <MemoryList notes={notes} filter={filter} onFilter={setFilter} />
            </>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
