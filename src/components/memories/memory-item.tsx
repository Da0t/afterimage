"use client";
import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import type { Viewpoint } from "@/scene/types";
import Alert from "../alert";
import Disclosure from "../disclosure";

/** One memory, with correction and deletion for its author. */
export default function MemoryItem({
  note,
  own,
  focus,
  selected,
}: {
  note: Doc<"memories">;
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
  const open = selected || editing || confirm;
  return (
    <li ref={element} data-selected={selected}>
      <button
        aria-pressed={selected}
        className="memory-item"
        onClick={() => focus(note)}
      >
        <span className="memory-text">{note.text}</span>
        <small>
          {own ? "You" : "Another member"}, {note.memoryDate}. Personal memory
        </small>
      </button>
      {open && (own || !!note.history?.length || error) && (
        <div className="memory-more">
          {own && !editing && !confirm && (
            <div className="actions">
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
                  autoFocus
                  required
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <label>
                When was it?
                <input
                  maxLength={100}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </label>
              <p className="hint">
                The earlier wording is kept in the history. The room itself does
                not change.
              </p>
              <div className="actions">
                <button className="primary" disabled={busy}>
                  Save correction
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditing(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
          {confirm && (
            <>
              <p>
                Delete this memory and its earlier wordings? This cannot be
                undone.
              </p>
              <div className="actions">
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await remove({ memoryId: note._id });
                    } catch {
                      setError("Could not delete. Try again.");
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
            </>
          )}
          {!!note.history?.length && (
            <Disclosure title="Earlier wordings" className="history">
              {[...note.history].reverse().map((entry, i) => (
                <div key={i}>
                  <blockquote>{entry.text}</blockquote>
                  <p className="hint">{entry.memoryDate}</p>
                </div>
              ))}
            </Disclosure>
          )}
          {error && <Alert>{error}</Alert>}
        </div>
      )}
    </li>
  );
}
