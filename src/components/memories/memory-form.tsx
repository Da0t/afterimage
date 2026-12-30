"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useRoomState } from "../room/room-context";

export type Draft = { text: string; date: string };
export const emptyDraft: Draft = { text: "", date: "" };

/** The draft lives in the panel, so opening another scene does not lose it. */
export default function MemoryForm({
  room,
  draft,
  onDraft,
  onMessage,
  onClose,
}: {
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onMessage: (message: string) => void;
  onClose: () => void;
}) {
  const { capture } = useRoomState();
  const save = useMutation(api.memories.save);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const view = capture();
    if (!view) return;
    setBusy(true);
    onMessage("");
    try {
      await save({
        ...room,
        ...view,
        text: draft.text,
        memoryDate: draft.date.trim() || "Unknown",
      });
      onDraft({ ...draft, text: "" });
      onMessage("Memory saved.");
      onClose();
    } catch {
      onMessage(
        "Could not save. Your words are still here. Check your connection and try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <label>
        What happened here?
        <textarea
          autoFocus
          required
          maxLength={2000}
          value={draft.text}
          onChange={(e) => onDraft({ ...draft, text: e.target.value })}
        />
      </label>
      <label>
        When was it?
        <input
          maxLength={100}
          value={draft.date}
          onChange={(e) => onDraft({ ...draft, date: e.target.value })}
          placeholder="Summer 1998, or a guess"
        />
      </label>
      <p className="hint">
        This saves the view you have now. Move the room first if you want a
        different spot.
      </p>
      <div className="actions">
        <button className="primary" disabled={busy || !draft.text.trim()}>
          {busy ? "Saving…" : "Save here"}
        </button>
        <button type="button" disabled={busy} onClick={onClose}>
          Cancel
        </button>
      </div>
    </form>
  );
}
