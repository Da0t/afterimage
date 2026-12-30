"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { api } from "../../../convex/_generated/api";
import MemoryFields, { type Draft } from "./memory-fields";
import Reading from "./reading";

/** A correction in progress. It remembers which version it started from. */
export type Correction = Draft & { id: string; revision: number };

export type Note = FunctionReturnType<typeof api.memories.list>[number];

/** A saved memory, with correction and deletion for its author. */
export default function SavedMemory({
  note,
  own,
  canChange,
  correction,
  onCorrection,
  onNext,
  onLeave,
}: {
  note: Note;
  own: boolean;
  /** Authors lose this when the owner only lets them look. */
  canChange: boolean;
  correction: Correction | null;
  onCorrection: (correction: Correction | null) => void;
  onNext?: () => void;
  /** Goes back to the whole room, also after this memory is deleted. */
  onLeave: () => void;
}) {
  const correct = useMutation(api.memories.correct),
    remove = useMutation(api.memories.remove);
  const [confirm, setConfirm] = useState(false),
    [earlier, setEarlier] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");

  if (correction && canChange)
    return (
      <MemoryFields
        title="Correct this memory"
        draft={correction}
        onDraft={(draft) => onCorrection({ ...correction, ...draft })}
        busy={busy}
        submit="Save correction"
        hint="The earlier wording is kept."
        problem={error}
        onCancel={() => {
          setError("");
          onCorrection(null);
        }}
        onSubmit={async () => {
          setBusy(true);
          setError("");
          try {
            await correct({
              memoryId: note._id,
              text: correction.text,
              memoryDate: correction.date,
              expectedRevision: correction.revision,
            });
            onCorrection(null);
          } catch {
            setError(
              "Could not update. The memory may have changed. Cancel and reopen to try again.",
            );
          } finally {
            setBusy(false);
          }
        }}
      />
    );

  const history = [...(note.history ?? [])].reverse();
  return (
    <Reading
      note={note}
      byline={
        own
          ? "Written by you"
          : `Written by ${note.authorName ?? "someone without a name"}`
      }
    >
      {confirm && canChange ? (
        <div className="confirm">
          <p>
            Delete this memory and its earlier wordings? This cannot be undone.
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  await remove({ memoryId: note._id });
                  onLeave();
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
        </div>
      ) : (
        <div className="actions">
          {onNext && <button onClick={onNext}>Next memory</button>}
          <button className="quiet" onClick={onLeave}>
            Back to the whole room
          </button>
          {history.length > 0 && (
            <button
              className="quiet"
              aria-expanded={earlier}
              onClick={() => setEarlier(!earlier)}
            >
              Earlier wordings
            </button>
          )}
          {canChange && (
            <>
              <button
                className="quiet"
                onClick={() =>
                  onCorrection({
                    id: note._id,
                    text: note.text,
                    date: note.memoryDate,
                    revision: note.revision ?? 0,
                  })
                }
              >
                Correct
              </button>
              <button className="quiet" onClick={() => setConfirm(true)}>
                Delete
              </button>
            </>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      {earlier && (
        <ol className="earlier">
          {history.map((entry, i) => (
            <li key={i}>
              <span>{entry.memoryDate}</span>
              <q>{entry.text}</q>
            </li>
          ))}
        </ol>
      )}
    </Reading>
  );
}
