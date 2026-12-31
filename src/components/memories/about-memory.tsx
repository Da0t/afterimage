"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import KeptPhoto from "../scenes/kept-photo";
import { reasonFor } from "../scenes/keep-scene";
import { called, onDay, starting } from "./people";
import { ChoosePhotos, sendPhotos } from "./photos";
import { startEdit, type Edit, type Note } from "./saved-memory";

type Detail = NonNullable<FunctionReturnType<typeof api.memories.detail>>;
type Suggestion = Detail["suggestions"][number];
/** Runs one change at a time and shows why it failed. */
type Run = (change: () => Promise<unknown>) => Promise<void>;

/** Where a memory comes from: who, when, original photos and every wording. */
export default function AboutMemory({
  note,
  onEdit,
  onDeleted,
}: {
  note: Note;
  onEdit: (edit: Edit) => void;
  onDeleted: () => void;
}) {
  const detail = useQuery(api.memories.detail, { memoryId: note._id });
  const [busy, setBusy] = useState(false),
    [problem, setProblem] = useState("");
  const run: Run = async (change) => {
    setBusy(true);
    setProblem("");
    try {
      await change();
    } catch (error) {
      setProblem(reasonFor(error, "Could not save the change. Try again."));
    } finally {
      setBusy(false);
    }
  };
  if (!detail)
    return (
      <p role="status" className="hint">
        {detail === null ? "This memory was deleted." : "Opening…"}
      </p>
    );
  const { author, message } = detail;
  const shared = { note, detail, busy, run };
  return (
    <>
      <dl className="facts">
        <dt>Happened</dt>
        <dd>{note.memoryDate}</dd>
        <dt>{message ? "Added by" : "Written by"}</dt>
        <dd>
          {starting(author)}, {onDay(detail.writtenAt)}
        </dd>
        <dt>Source</dt>
        <dd>
          {message
            ? "A message someone sent"
            : detail.evidenceType === "inference"
              ? "Suggested by software, not remembered"
              : detail.photos.length
                ? "A recollection, with original photos"
                : "A recollection"}
        </dd>
      </dl>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <Suggestions {...shared} onEdit={onEdit} />
      {message && (
        <section>
          <h3>The message as it was sent</h3>
          {message.text && <blockquote>{message.text}</blockquote>}
          {message.sentAt && <p className="hint">Sent {message.sentAt}</p>}
        </section>
      )}
      <Photos {...shared} onProblem={setProblem} />
      {detail.wordings.length > 1 && (
        <section>
          <h3>How the words changed</h3>
          <ol className="wordings">
            {[...detail.wordings].reverse().map((wording, i) => (
              <li key={i}>
                <p className="hint">
                  {starting(wording.by)} on {onDay(wording.at)}
                  {wording.acceptedBy &&
                    `, accepted by ${called(wording.acceptedBy)}`}
                </p>
                <p>
                  {wording.memoryDate}: <q>{wording.text}</q>
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {detail.can.correct && <Delete {...shared} onDeleted={onDeleted} />}
    </>
  );
}

type Shared = { note: Note; detail: Detail; busy: boolean; run: Run };

function Photos({
  note,
  detail,
  busy,
  run,
  onProblem,
}: Shared & { onProblem: (problem: string) => void }) {
  const { getAccessToken } = useAccessToken();
  const add = useMutation(api.evidence.addPhotos),
    remove = useMutation(api.evidence.removePhoto);
  const { photos, can } = detail;
  return (
    <section>
      <h3>Original photos</h3>
      {photos.length > 0 ? (
        <ul className="reference-photos">
          {photos.map((photo) => (
            <li key={photo.evidenceId}>
              <KeptPhoto workspaceId={note.workspaceId} photo={photo} />
              <div className="actions">
                <p className="hint">
                  {photo.takenOn && `Taken ${photo.takenOn}. `}
                  Added by {photo.addedBy ?? "someone without a name"} on{" "}
                  {onDay(photo.addedAt)}
                </p>
                {can.review && (
                  <button
                    className="quiet"
                    aria-label={`Remove ${photo.name ?? "this photo"}`}
                    disabled={busy}
                    onClick={() =>
                      run(() => remove({ evidenceId: photo.evidenceId }))
                    }
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">No photo stands behind this memory yet.</p>
      )}
      {can.correct ? (
        <ChoosePhotos
          already={photos.length}
          disabled={busy}
          onProblem={onProblem}
          onChoose={(files) =>
            run(async () =>
              add({
                memoryId: note._id,
                photoAssetIds: await sendPhotos(
                  note.workspaceId,
                  files,
                  getAccessToken,
                ),
              }),
            )
          }
        >
          {busy ? "Saving…" : "Add a photo"}
        </ChoosePhotos>
      ) : (
        can.suggest && (
          <p className="hint">
            To add {photos.length ? "another" : "one"}, use Suggest a
            correction.
          </p>
        )
      )}
    </section>
  );
}

function Suggestions({
  onEdit,
  ...shared
}: Shared & { onEdit: (edit: Edit) => void }) {
  const { suggestions } = shared.detail;
  const waiting = suggestions.filter((item) => !item.declinedBy);
  const declined = suggestions.filter((item) => item.declinedBy);
  return (
    <>
      {waiting.length > 0 && (
        <section>
          <h3>Suggested corrections</h3>
          <ul className="suggestions">
            {waiting.map((item) => (
              <OneSuggestion key={item._id} {...shared} item={item} />
            ))}
          </ul>
        </section>
      )}
      {declined.length > 0 && (
        <details>
          <summary>Declined corrections</summary>
          <ul className="suggestions">
            {declined.map((item) => (
              <OneSuggestion key={item._id} {...shared} item={item}>
                {item.by.you && shared.detail.can.tellDifferently && (
                  <button
                    onClick={() =>
                      onEdit(
                        startEdit("tell", shared.note, {
                          text: item.text,
                          date: item.memoryDate,
                          keptPhotos: item.photos.map((photo) => photo.assetId),
                        }),
                      )
                    }
                  >
                    Tell it as my own account
                  </button>
                )}
              </OneSuggestion>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

function OneSuggestion({
  note,
  detail,
  busy,
  run,
  item,
  children,
}: Shared & { item: Suggestion; children?: React.ReactNode }) {
  const review = useMutation(api.corrections.review),
    takeBack = useMutation(api.corrections.takeBack);
  const answer = (accept: boolean) =>
    run(() =>
      review({
        correctionId: item._id,
        accept,
        // What this person has in front of them.
        expectedRevision: detail.revision,
      }),
    );
  const canTakeBack = item.by.you && detail.can.takeBack;
  return (
    <li>
      <p className="hint">
        {starting(item.by)} on {onDay(item.at)}
        {item.declinedBy && `, declined by ${called(item.declinedBy)}`}
      </p>
      {item.memoryDate !== note.memoryDate && (
        <p>
          <s>{note.memoryDate}</s> {item.memoryDate}
        </p>
      )}
      {item.text === note.text ? (
        <p className="hint">The words stay the same.</p>
      ) : (
        <blockquote>{item.text}</blockquote>
      )}
      {item.photos.length > 0 && (
        <div className="reference-photos">
          {item.photos.map((photo) => (
            <KeptPhoto
              key={photo.evidenceId}
              workspaceId={note.workspaceId}
              photo={photo}
            />
          ))}
        </div>
      )}
      {!item.declinedBy && item.outdated && (
        <p className="hint">
          The memory was reworded after this was suggested. Accepting replaces
          the newer words.
        </p>
      )}
      <div className="actions">
        {!item.declinedBy && detail.can.review && (
          <>
            <button
              className="primary"
              disabled={busy}
              onClick={() => answer(true)}
            >
              Accept
            </button>
            <button disabled={busy} onClick={() => answer(false)}>
              Decline
            </button>
          </>
        )}
        {children}
        {canTakeBack && (
          <button
            className="quiet"
            disabled={busy}
            onClick={() => run(() => takeBack({ correctionId: item._id }))}
          >
            {item.declinedBy ? "Delete" : "Take it back"}
          </button>
        )}
      </div>
    </li>
  );
}

function Delete({
  note,
  busy,
  run,
  onDeleted,
}: Shared & { onDeleted: () => void }) {
  const remove = useMutation(api.memories.remove);
  const [confirm, setConfirm] = useState(false);
  return confirm ? (
    <div className="confirm">
      <p>
        Delete this memory with its photos, suggestions and earlier wordings?
        This cannot be undone. What others remember about it stays.
      </p>
      <div className="actions">
        <button
          className="danger"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await remove({ memoryId: note._id });
              onDeleted();
            })
          }
        >
          Delete permanently
        </button>
        <button disabled={busy} onClick={() => setConfirm(false)}>
          Keep memory
        </button>
      </div>
    </div>
  ) : (
    <button className="quiet" onClick={() => setConfirm(true)}>
      Delete this memory
    </button>
  );
}
