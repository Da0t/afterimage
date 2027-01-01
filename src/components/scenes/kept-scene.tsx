"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { lostInWords } from "../sharing/lost";
import { useRoomState, type Version } from "../room/room-context";
import { titleOf } from "../timeline/eras";
import { sizeOf } from "./files";
import { reasonFor } from "./keep-scene";
import KeptPhoto from "./kept-photo";

/** One scene of the room: what it is, going to it, and changing it. */
export default function KeptScene({
  workspaceId,
  version,
  open,
  onOpen,
  removable,
}: {
  workspaceId: Id<"workspaces">;
  version: Version;
  /** It is the one on screen. */
  open: boolean;
  onOpen: () => void;
  removable: boolean;
}) {
  const { arrangement, setStartView } = useRoomState();
  const describe = useMutation(api.worlds.describe),
    arrange = useMutation(api.worlds.arrange),
    setOpening = useMutation(api.worlds.setOpening),
    remove = useMutation(api.worlds.removeVersion);
  const [view, setView] = useState<"read" | "edit" | "remove">("read"),
    [photos, setPhotos] = useState(false),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(""),
    [problem, setProblem] = useState("");
  const at = { workspaceId, versionId: version._id };
  const contents = useQuery(api.erase.contents, view === "remove" ? at : "skip");
  const inside = contents && lostInWords(contents);
  const { scene } = version;
  const title = titleOf(version);

  async function run(change: () => Promise<unknown>, after = "") {
    setBusy(true);
    setProblem("");
    setDone("");
    try {
      await change();
      setDone(after);
      setView("read");
    } catch (error) {
      setProblem(reasonFor(error, "Could not save the change. Try again."));
    } finally {
      setBusy(false);
    }
  }
  const facts = [
    version.approximateDate !== title && version.approximateDate,
    scene ? version.provenance : "Used until the room has its own scan",
    scene && sizeOf(scene.sizeBytes),
  ].filter(Boolean);

  return (
    <li className="kept-scene">
      <h4>{title}</h4>
      <p className="hint">{facts.join(" · ")}</p>
      {view === "edit" ? (
        <Words
          version={version}
          busy={busy}
          onCancel={() => setView("read")}
          onSave={(words) => run(() => describe({ ...at, ...words }))}
        />
      ) : view === "remove" ? (
        <>
          <p role="status">
            {!contents
              ? "Looking at what is in it…"
              : `Remove this scene and its files from the room? ${inside && `This also deletes ${inside}. `}This cannot be undone.`}
          </p>
          <div className="actions">
            <button
              className="danger"
              disabled={busy || !contents}
              onClick={() => run(() => remove(at))}
            >
              Remove permanently
            </button>
            <button disabled={busy} onClick={() => setView("read")}>
              Keep it
            </button>
          </div>
        </>
      ) : (
        <div className="actions">
          {open ? (
            <span className="here">You are here</span>
          ) : (
            <button onClick={onOpen}>Go there</button>
          )}
          {version.photos.length > 0 && (
            <button
              className="quiet"
              aria-expanded={photos}
              onClick={() => setPhotos(!photos)}
            >
              Photos
            </button>
          )}
          {scene && version.canChange && (
            <button className="quiet" onClick={() => setView("edit")}>
              Edit
            </button>
          )}
          {open && scene && version.canChange && (
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  setStartView();
                  const placed = arrangement();
                  if (placed) await arrange({ ...at, ...placed });
                }, "Everyone now starts from this view.")
              }
            >
              Start from this view
            </button>
          )}
          {version.canSetOpening && !version.opening && (
            <button
              className="quiet"
              disabled={busy}
              onClick={() =>
                run(() => setOpening(at), "The room now opens here.")
              }
            >
              Open the room here
            </button>
          )}
          {removable && version.canRemove && (
            <button className="quiet" onClick={() => setView("remove")}>
              Remove
            </button>
          )}
        </div>
      )}
      <p role="status" className="hint">
        {done}
      </p>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      {photos && (
        <div className="reference-photos">
          {version.photos.map((photo) => (
            <KeptPhoto
              key={photo.assetId}
              workspaceId={workspaceId}
              photo={photo}
            />
          ))}
        </div>
      )}
    </li>
  );
}

function Words({
  version,
  busy,
  onSave,
  onCancel,
}: {
  version: Version;
  busy: boolean;
  onSave: (words: {
    approximateDate: string;
    name?: string;
    provenance?: string;
  }) => void;
  onCancel: () => void;
}) {
  const named = version.eraLabel !== version.approximateDate;
  const [date, setDate] = useState(version.approximateDate ?? ""),
    [name, setName] = useState(named ? version.eraLabel : ""),
    [made, setMade] = useState(version.provenance ?? "");
  return (
    <form
      className="scene-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          approximateDate: date,
          name: name || undefined,
          provenance: made || undefined,
        });
      }}
    >
      <label>
        When did the room look like this?
        <input
          autoFocus
          required
          maxLength={100}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
      </label>
      <label>
        A name, if it has one
        <input
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label>
        How it was made, if you know
        <input
          maxLength={200}
          value={made}
          onChange={(e) => setMade(e.target.value)}
        />
      </label>
      <div className="actions">
        <button className="primary" disabled={busy || !date.trim()}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
