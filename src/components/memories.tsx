"use client";
import { useState } from "react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
export type Viewpoint = {
  position: number[];
  camera: number[];
  target: number[];
};
export default function Memories({
  capture,
  focus,
  local,
}: {
  capture: () => Viewpoint | null;
  focus: (view: Viewpoint) => void;
  local: boolean;
}) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { user, signOut } = useAuth();
  const room = useQuery(api.memories.room, isAuthenticated ? {} : "skip");
  const notes = useQuery(
    api.memories.list,
    isAuthenticated && room ? room : "skip",
  );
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
              <ul>
                {notes?.map((note) => (
                  <li key={note._id}>
                    <button className="memory-item" onClick={() => focus(note)}>
                      <span>{note.text}</span>
                      <small>
                        <span>{note.memoryDate}</span>
                        <span>
                          {note.author === user?.id ? "You" : "Contributor"}
                        </span>
                        <span>Personal memory</span>
                      </small>
                    </button>
                  </li>
                ))}
              </ul>
              {notes?.length === 0 && <p>No memories yet.</p>}
            </>
          )}
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
