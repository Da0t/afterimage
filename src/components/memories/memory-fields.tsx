"use client";
import type { FormEvent, ReactNode } from "react";
import { ChoosePhotos } from "./photos";

export type Draft = { text: string; date: string; photos: File[] };
export const emptyDraft: Draft = { text: "", date: "", photos: [] };

/** The words, the date, photos and the buttons, shared by everything one can write. */
export default function MemoryFields({
  title,
  about,
  draft,
  onDraft,
  photoProblem,
  busy,
  submit,
  onSubmit,
  onCancel,
  hint,
  problem,
}: {
  title: string;
  /** What someone else wrote, when this answers it. */
  about?: ReactNode;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  /** Takes the reason a photo was refused. Without it, there are no photos here. */
  photoProblem?: (problem: string) => void;
  busy: boolean;
  submit: string;
  onSubmit: () => void;
  onCancel: () => void;
  hint: ReactNode;
  problem: string;
}) {
  return (
    <form
      className="fields"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {about}
      <label className="words-field">
        {title}
        <textarea
          autoFocus
          required
          maxLength={2000}
          value={draft.text}
          onChange={(e) => onDraft({ ...draft, text: e.target.value })}
        />
      </label>
      {draft.photos.length > 0 && (
        <ul className="chosen">
          {draft.photos.map((photo, i) => (
            <li key={i}>
              <span>{photo.name}</span>
              <button
                type="button"
                className="quiet"
                aria-label={`Leave out ${photo.name}`}
                disabled={busy}
                onClick={() =>
                  onDraft({
                    ...draft,
                    photos: draft.photos.filter((_, other) => other !== i),
                  })
                }
              >
                Leave out
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="details">
        <label>
          When was it?
          <input
            maxLength={100}
            value={draft.date}
            onChange={(e) => onDraft({ ...draft, date: e.target.value })}
            placeholder="Summer 1998, or a guess"
          />
        </label>
        {problem ? (
          <p role="alert" className="problem">
            {problem}
          </p>
        ) : (
          <p className="hint">{hint}</p>
        )}
        <div className="actions">
          <button className="primary" disabled={busy || !draft.text.trim()}>
            {busy ? "Saving…" : submit}
          </button>
          <button type="button" disabled={busy} onClick={onCancel}>
            Cancel
          </button>
          {photoProblem && (
            <ChoosePhotos
              already={draft.photos.length}
              disabled={busy}
              onProblem={photoProblem}
              onChoose={(photos) =>
                onDraft({ ...draft, photos: [...draft.photos, ...photos] })
              }
            >
              Add a photo
            </ChoosePhotos>
          )}
        </div>
      </div>
    </form>
  );
}
