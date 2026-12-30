"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { useRoomState } from "../room/room-context";
import { reasonFor } from "../scenes/keep-scene";
import MemoryFields, { type Draft } from "./memory-fields";
import { called, count, type Person } from "./people";
import { sendPhotos } from "./photos";
import Reading from "./reading";

/**
 * Words in progress about a saved memory: a correction of one's own, one
 * suggested to someone else, or another account of the same moment.
 */
export type Edit = Draft & {
  id: Id<"memories">;
  kind: "correct" | "suggest" | "tell";
  /** The wording this started from. */
  revision: number;
  /** Photos that are in the room already, from a declined suggestion. */
  keptPhotos?: Id<"assets">[];
};

export type Note = FunctionReturnType<typeof api.memories.list>[number];

export const startEdit = (
  kind: Edit["kind"],
  note: Note,
  words: Partial<Draft & Pick<Edit, "keptPhotos">> = kind === "tell"
    ? {}
    : { text: note.text, date: note.memoryDate },
): Edit => ({
  text: "",
  date: "",
  photos: [],
  ...words,
  kind,
  id: note._id,
  revision: note.revision ?? 0,
});

function bylineOf(note: Note, own: boolean, latest?: Person) {
  const author = called({ name: note.authorName, you: own });
  const line = note.sourceContributionId
    ? `Sent in a message, added by ${author}`
    : `Written by ${author}`;
  // Nobody's name may stand alone over words someone else chose.
  return note.history?.length && note.history.at(-1)!.changedBy !== note.author
    ? `${line}, reworded by ${latest ? called(latest) : "someone else"}`
    : line;
}

/** A saved memory with the accounts beside it, and writing about it. */
export default function SavedMemory({
  note,
  others,
  userId,
  edit,
  onEdit,
  onOpen,
  onNext,
  onLeave,
}: {
  note: Note;
  /** The same moment, told by other people. */
  others: Note[];
  userId?: string;
  edit: Edit | null;
  onEdit: (edit: Edit | null) => void;
  /** Opens another account of this moment. */
  onOpen: (id: string) => void;
  onNext?: () => void;
  /** Goes back to the whole room. */
  onLeave: () => void;
}) {
  const { panel, openPanel } = useRoomState();
  const detail = useQuery(api.memories.detail, { memoryId: note._id });
  const [done, setDone] = useState("");
  const own = note.author === userId;

  if (edit && detail?.can[ability[edit.kind]])
    return (
      <EditMemory
        note={note}
        author={detail.author}
        edit={edit}
        onEdit={onEdit}
        onDone={(id) => {
          onEdit(null);
          if (id) onOpen(id);
          else if (edit.kind === "suggest")
            setDone(
              `Suggested. ${detail.author.name ?? "The author"} or the owner of the room can accept it.`,
            );
        }}
      />
    );

  const waiting =
    detail?.suggestions.filter((item) => !item.declinedBy).length ?? 0;
  const has = [
    detail?.photos.length ? count(detail.photos.length, "photo") : "",
    waiting ? count(waiting, "suggestion") : "",
  ].filter(Boolean);
  const start = (kind: Edit["kind"]) => {
    setDone("");
    onEdit(startEdit(kind, note));
  };
  return (
    <Reading
      note={note}
      byline={bylineOf(note, own, detail?.wordings.at(-1)?.by)}
      others={others.map((other) => ({
        id: other._id,
        text: other.text,
        memoryDate: other.memoryDate,
        byline: bylineOf(other, other.author === userId),
      }))}
      onOther={onOpen}
    >
      <div className="actions">
        {onNext && <button onClick={onNext}>Next memory</button>}
        <button className="quiet" onClick={onLeave}>
          Back to the whole room
        </button>
        <button
          className="quiet"
          aria-expanded={panel === "memory"}
          aria-controls="memory"
          onClick={() => openPanel(panel === "memory" ? null : "memory")}
        >
          {has.length ? `Details, ${has.join(", ")}` : "Details"}
        </button>
        {detail?.can.correct && (
          <button className="quiet" onClick={() => start("correct")}>
            Correct
          </button>
        )}
        {detail?.can.suggest && (
          <button className="quiet" onClick={() => start("suggest")}>
            Suggest a correction
          </button>
        )}
        {detail?.can.tellDifferently && (
          <button className="quiet" onClick={() => start("tell")}>
            I remember it differently
          </button>
        )}
      </div>
      <p role="status" className="hint">
        {done}
      </p>
    </Reading>
  );
}

const ability = {
  correct: "correct",
  suggest: "suggest",
  tell: "tellDifferently",
} as const;

function EditMemory({
  note,
  author,
  edit,
  onEdit,
  onDone,
}: {
  note: Note;
  author: Person;
  edit: Edit;
  onEdit: (edit: Edit | null) => void;
  /** Gets the ID of a new memory, when one was made. */
  onDone: (id?: Id<"memories">) => void;
}) {
  const { getAccessToken } = useAccessToken();
  const correct = useMutation(api.memories.correct),
    suggest = useMutation(api.corrections.suggest),
    tell = useMutation(api.memories.tellDifferently);
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const { kind } = edit;
  const revision = note.revision ?? 0;
  const changed = kind !== "tell" && revision !== edit.revision;
  const name = author.name ?? "The author";
  const words = {
    correct: {
      title: "Correct this memory",
      submit: "Save correction",
      hint: "The earlier wording is kept.",
    },
    suggest: {
      title: "How should it read?",
      submit: "Suggest it",
      hint: `Nothing changes until ${name} or the owner of the room accepts.`,
    },
    tell: {
      title: "How do you remember it?",
      submit: "Save my account",
      hint: edit.keptPhotos?.length
        ? `Both accounts stay, side by side. This one keeps your ${count(edit.keptPhotos.length, "photo")}.`
        : "Both accounts stay, side by side.",
    },
  }[kind];

  async function send() {
    const { text, date: memoryDate } = edit;
    const memoryId = note._id;
    if (kind === "correct") {
      await correct({ memoryId, text, memoryDate, expectedRevision: revision });
      return;
    }
    const photoAssetIds = [
      ...(edit.keptPhotos ?? []),
      ...(await sendPhotos(note.workspaceId, edit.photos, getAccessToken)),
    ];
    const answer = { memoryId, text, memoryDate, photoAssetIds };
    if (kind === "tell") return await tell(answer);
    await suggest({ ...answer, expectedRevision: revision });
  }
  return (
    <MemoryFields
      {...words}
      about={
        (kind === "tell" || changed) && (
          <p className="answered">
            {changed
              ? "It was reworded while you were writing. It now reads: "
              : `${author.you ? "You" : name} wrote: `}
            <q>{note.text}</q>
          </p>
        )
      }
      draft={edit}
      onDraft={(draft) => onEdit({ ...edit, ...draft })}
      photoProblem={kind === "correct" ? undefined : setProblem}
      busy={busy}
      problem={problem}
      onCancel={() => onEdit(null)}
      onSubmit={async () => {
        setBusy(true);
        setProblem("");
        try {
          onDone(await send());
        } catch (error) {
          setProblem(
            reasonFor(
              error,
              "Could not save. Your words are still here. Try again.",
            ),
          );
          setBusy(false);
        }
      }}
    />
  );
}
