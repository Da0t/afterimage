"use client";
import SemanticSearch from "./semantic-search";
import { useEffect, useRef, useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
export type Viewpoint = {
  position: number[];
  camera: number[];
  target: number[];
};
export type MemoryMarker = Viewpoint & { id: string };
export default function Memories({
  capture,
  focus,
  local,
  onMarkers,
  selectedId,
  onSelect,
}: {
  capture: () => Viewpoint | null;
  focus: (view: Viewpoint) => void;
  local: boolean;
  onMarkers: (markers: MemoryMarker[]) => void;
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user, signOut } = useAuth();
  const room = useQuery(api.memories.room, isAuthenticated ? {} : "skip");
  const notes = useQuery(
    api.memories.list,
    isAuthenticated && room ? room : "skip",
  );
  useEffect(() => {
    onMarkers(
      !local && isAuthenticated
        ? (notes ?? []).map((note) => ({ ...note, id: note._id }))
        : [],
    );
    return () => onMarkers([]);
  }, [notes, local, isAuthenticated, onMarkers]);
  const [filter, setFilter] = useState("");
  const start = useMutation(api.memories.start);
  const save = useMutation(api.memories.save);
  const [text, setText] = useState("");
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const view = capture();
    if (!view || !room || local) return;
    setBusy(true);
    setMessage("");
    try {
      await save({
        ...room,
        ...view,
        text,
        memoryDate: date.trim() || "Unknown",
      });
      setText("");
      setMessage("Memory saved.");
    } catch {
      setMessage(
        "Could not save. Check your connection and access, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }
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
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await start();
                } catch {
                  setMessage("Could not create your room.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              Create private room
            </button>
          ) : (
            <>
              <form onSubmit={submit}>
                <label>
                  Your memory
                  <textarea
                    required
                    maxLength={2000}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="What happened here?"
                  />
                </label>
                <label>
                  Date or year{" "}
                  <input
                    maxLength={100}
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    placeholder="For example, summer 1998"
                  />
                </label>
                <p>Move to a spot, then save your memory here.</p>
                <button disabled={busy || !text.trim()}>
                  {busy ? "Saving…" : "Save here"}
                </button>
              </form>
              <SemanticSearch
                room={room}
                focus={(note) => {
                  onSelect(note._id);
                  focus(note);
                }}
              />
              <label>
                Find a memory
                <input
                  type="search"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder="Search notes or dates"
                />
              </label>
              <p>Showing up to 100 recent memories.</p>
              <ul>
                {notes
                  ?.filter((note) =>
                    (note.text + " " + note.memoryDate)
                      .toLowerCase()
                      .includes(filter.toLowerCase()),
                  )
                  .map((note) => (
                    <MemoryItem
                      key={note._id}
                      note={note}
                      own={note.author === user?.id}
                      selected={selectedId === note._id}
                      focus={(view) => {
                        onSelect(note._id);
                        focus(view);
                      }}
                    />
                  ))}
              </ul>
              {notes?.length === 0 && <p>No memories yet.</p>}
              {!!notes?.length &&
                filter &&
                !notes.some((note) =>
                  (note.text + " " + note.memoryDate)
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                ) && <p>No memories match your search.</p>}
            </>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}

function MemoryItem({
  note,
  own,
  focus,
  selected,
}: {
  note: import("../../convex/_generated/dataModel").Doc<"memories">;
  own: boolean;
  selected: boolean;
  focus: (view: Viewpoint) => void;
}) {
  const element = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (selected)
      element.current?.scrollIntoView({
        block: "nearest",
        behavior: "instant",
      });
  }, [selected]);
  const correct = useMutation(api.memories.correct),
    remove = useMutation(api.memories.remove);
  const [editing, setEditing] = useState(false),
    [text, setText] = useState(note.text),
    [date, setDate] = useState(note.memoryDate),
    [revision, setRevision] = useState(note.revision ?? 0),
    [confirm, setConfirm] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function update(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await correct({
        memoryId: note._id,
        text,
        memoryDate: date,
        expectedRevision: revision,
      });
      setEditing(false);
    } catch {
      setError(
        "Could not update. The memory may have changed. Cancel and reopen to try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <li ref={element} data-selected={selected}>
      <button
        aria-pressed={selected}
        className="memory-item"
        onClick={() => focus(note)}
      >
        <span>{note.text}</span>
        <small>
          <span>{note.memoryDate}</span>
          <span>{own ? "You" : "Contributor"}</span>
          <span>Personal memory</span>
        </small>
      </button>
      {own && (
        <div className="memory-actions">
          <button
            onClick={() => {
              setText(note.text);
              setDate(note.memoryDate);
              setRevision(note.revision ?? 0);
              setEditing(true);
              setError("");
            }}
          >
            Correct
          </button>
          <button onClick={() => setConfirm(true)}>Delete</button>
        </div>
      )}
      {editing && (
        <form onSubmit={update}>
          <label>
            Correction
            <textarea
              required
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <label>
            Date or year
            <input
              maxLength={100}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          <p>Changes update this note. The room geometry stays the same.</p>
          <button disabled={busy}>Save correction</button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setEditing(false)}
          >
            Cancel
          </button>
        </form>
      )}
      {confirm && (
        <div className="delete-confirm">
          <p>
            Delete this memory and its correction history? This cannot be
            undone.
          </p>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await remove({ memoryId: note._id });
              } catch {
                setError("Could not delete. Please try again.");
                setBusy(false);
              }
            }}
          >
            Delete permanently
          </button>
          <button disabled={busy} onClick={() => setConfirm(false)}>
            Keep memory
          </button>
        </div>
      )}
      {!!note.history?.length && (
        <details className="history">
          <summary>Correction history</summary>
          {[...note.history].reverse().map((entry, i) => (
            <div key={i}>
              <p>{entry.text}</p>
              <small>{entry.memoryDate}</small>
            </div>
          ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </li>
  );
}
