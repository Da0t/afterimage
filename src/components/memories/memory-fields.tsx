"use client";
import type { FormEvent, ReactNode } from "react";
import SpotDepth from "../room/spot-depth";
import Thumbnail from "../thumbnail";
import { ChoosePhotos } from "./photos";

export type Draft = { text: string; date: string; photos: File[] };
export const emptyDraft: Draft = { text: "", date: "", photos: [] };

/** What moving a spot takes on this device. */
export const pointWord = () =>
  matchMedia("(pointer: coarse)").matches ? "Tap" : "Click";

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
  spot,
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
  /** Writing puts a new spot in the room, which can be moved nearer or farther. */
  spot?: boolean;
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
      {/* On phones the spot's own buttons would sit under these words. */}
      {spot && <SpotDepth />}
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
      {draft.photos.length > 0 && (
        <ul className="chosen">
          {draft.photos.map((photo, i) => (
            <li key={i}>
              <Thumbnail photo={photo} />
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
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="actions">
        <button className="primary" disabled={busy || !draft.text.trim()}>
          {busy ? "Saving…" : submit}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        {problem ? (
          <p role="alert" className="problem">
            {problem}
          </p>
        ) : (
          <p className="hint">{hint}</p>
        )}
      </div>
    </form>
  );
}
