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
}: {
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
  draft: Draft;
  onDraft: (draft: Draft) => void;
  onMessage: (message: string) => void;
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
    } catch {
      onMessage(
        "Could not save. Check your connection and access, then try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit}>
      <label>
        Your memory
        <textarea
          required
          maxLength={2000}
          value={draft.text}
          onChange={(e) => onDraft({ ...draft, text: e.target.value })}
          placeholder="What happened here?"
        />
      </label>
      <label>
        Date or year{" "}
        <input
          maxLength={100}
          value={draft.date}
          onChange={(e) => onDraft({ ...draft, date: e.target.value })}
          placeholder="For example, summer 1998"
        />
      </label>
      <p>Move to a spot, then save your memory here.</p>
      <button disabled={busy || !draft.text.trim()}>
        {busy ? "Saving…" : "Save here"}
      </button>
    </form>
  );
}
