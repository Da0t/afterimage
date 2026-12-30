"use client";
import type { FormEvent, ReactNode } from "react";

export type Draft = { text: string; date: string };
export const emptyDraft: Draft = { text: "", date: "" };

/** The words, the date and the buttons, shared by writing and correcting. */
export default function MemoryFields({
  title,
  draft,
  onDraft,
  busy,
  submit,
  onSubmit,
  onCancel,
  hint,
  problem,
}: {
  title: string;
  draft: Draft;
  onDraft: (draft: Draft) => void;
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
        </div>
      </div>
    </form>
  );
}
