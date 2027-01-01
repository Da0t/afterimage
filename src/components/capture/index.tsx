"use client";
import "./capture.css";
import { useContext, useState } from "react";
import type { Finding, PhotoFacts } from "../../../convex/lib/capture";
import { MOST_PHOTOS } from "../../../convex/lib/capture";
import type { Id } from "../../../convex/_generated/dataModel";
import Disclosure from "../disclosure";
import { FileRow } from "../file-button";
import { BackendEnabled } from "../providers";
import PanelBoundary from "../room/panel-boundary";
import { useRoom } from "../room/room-context";
import Findings from "./findings";
import { measurePhoto } from "./measure";
import Reviews from "./reviews";

/** Checking photos before they are made into a room, and the owner's decision about them. */
export default function PhotoChecks() {
  return useContext(BackendEnabled) ? (
    <PanelBoundary title="Photo checks">
      <InRoom />
    </PanelBoundary>
  ) : (
    <CheckPhotos />
  );
}

function InRoom() {
  const room = useRoom();
  return (
    <>
      {/* Another room starts a new form. */}
      <CheckPhotos
        key={room?.workspaceId}
        workspaceId={room?.workspaceId}
      />
      {room && <Reviews workspaceId={room.workspaceId} />}
    </>
  );
}

function CheckPhotos({ workspaceId }: { workspaceId?: Id<"workspaces"> }) {
  const [files, setFiles] = useState<File[]>([]),
    [date, setDate] = useState(""),
    [progress, setProgress] = useState(""),
    [problem, setProblem] = useState(""),
    [answer, setAnswer] = useState<{
      findings: Finding[];
      waiting: boolean;
    } | null>(null);
  const tooMany = files.length > MOST_PHOTOS;

  async function check() {
    setProblem("");
    setAnswer(null);
    try {
      const photos: PhotoFacts[] = [];
      // One at a time, because a decoded photo takes a lot of memory.
      for (const file of files) {
        setProgress(`Looking at photo ${photos.length + 1} of ${files.length}…`);
        photos.push(await measurePhoto(file));
      }
      const response = await fetch("/api/capture-review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId,
          capture: { approximateDate: date, photos },
        }),
      });
      const body = await response.json();
      if (response.ok) setAnswer(body);
      else setProblem(body.error);
    } catch {
      setProblem("Could not check these photos. Try again.");
    } finally {
      setProgress("");
    }
  }

  return (
    <Disclosure title="Check your photos" className="check-photos">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void check();
        }}
      >
        <p className="hint">
          Finds blurry photos, repeats and gaps before you build. The photos
          stay on this device. The room keeps their names, dates and
          measurements for people who can add to it.
        </p>
        <FileRow
          label="Photos of one room"
          title="Photos of one room"
          note={files.length > 0 && `${files.length} chosen`}
          accept="image/jpeg,image/png,image/heic,image/heif,.heic,.heif"
          multiple
          required
          onChoose={(chosen) => {
            setFiles(chosen);
            setAnswer(null);
          }}
        >
          {files.length ? "Change" : "Choose"}
        </FileRow>
        <label>
          When they were taken
          <input
            required
            maxLength={100}
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setAnswer(null);
            }}
            placeholder="December 2026, or a guess"
          />
        </label>
        <button disabled={!!progress || tooMany || !date.trim()}>
          {progress ? "Checking…" : "Check these photos"}
        </button>
        <p role="status" className="hint">
          {progress}
        </p>
        {(problem || tooMany) && (
          <p role="alert" className="problem">
            {tooMany ? `Choose up to ${MOST_PHOTOS} photos.` : problem}
          </p>
        )}
        {answer && (
          <div role="status">
            <p>
              {!answer.waiting
                ? "These photos cannot make a room yet."
                : "Checked. The owner of the room decides whether to use them."}
            </p>
            {/* A set that waits is listed with its findings below. */}
            {!answer.waiting && <Findings findings={answer.findings} />}
          </div>
        )}
      </form>
    </Disclosure>
  );
}
