"use client";
import "./memories.css";
import { Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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
  const add = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState(emptyDraft);
  const [writing, setWriting] = useState(false);
  const [filter, setFilter] = useState("");
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(false);

  function stopWriting() {
    setWriting(false);
    // The button is back in the page after the next paint.
    requestAnimationFrame(() => add.current?.focus());
  }

  return (
    <section className="memories" aria-label="Room memories">
      {isLoading ? (
        <p className="hint">Connecting…</p>
      ) : !isAuthenticated ? (
        <div className="welcome">
          <h1>Revisit places that time took away.</h1>
          <p>
            Move through a remembered room and leave a note on the exact spot
            where something happened. Only members of your room can read it.
          </p>
          <a className="button primary" href="/sign-in">
            Sign in
          </a>
          <p className="hint">Or drag the room to look around first.</p>
        </div>
      ) : (
        <>
          <div className="panel-heading">
            <h2>Memories</h2>
            <button className="plain" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
          {local ? (
            <p className="hint">
              Memories can only be saved in the room study for now, not in files
              you open.
            </p>
          ) : room === undefined ? (
            <p className="hint">Opening your room…</p>
          ) : !room ? (
            <div className="welcome">
              <h1>Start with an empty room.</h1>
              <p>
                It belongs to you, and nobody else can open it. Walk to a spot
                and write down what happened there.
              </p>
              <button
                className="primary"
                disabled={starting}
                onClick={async () => {
                  setStarting(true);
                  try {
                    await start();
                  } catch {
                    setMessage("Could not create your room. Try again.");
                  } finally {
                    setStarting(false);
                  }
                }}
              >
                Create my room
              </button>
            </div>
          ) : (
            <>
              {writing ? (
                <MemoryForm
                  room={room}
                  draft={draft}
                  onDraft={setDraft}
                  onMessage={setMessage}
                  onClose={stopWriting}
                />
              ) : (
                <button
                  ref={add}
                  className="primary"
                  onClick={() => {
                    setMessage("");
                    setWriting(true);
                  }}
                >
                  <Plus size={16} strokeWidth={1.5} aria-hidden />
                  Add a memory
                </button>
              )}
              <p role="status" className="hint">
                {message}
              </p>
              <MemoryList notes={notes} filter={filter} onFilter={setFilter} />
              <SemanticSearch
                room={room}
                focus={(note) => {
                  select(note._id);
                  focus(note);
                }}
              />
            </>
          )}
        </>
      )}
      {!room && (
        <p role="status" className="hint">
          {message}
        </p>
      )}
    </section>
  );
}
