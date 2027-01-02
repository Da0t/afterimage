"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAction } from "convex/react";
import { ConvexError } from "convex/values";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { reportFailure } from "@/lib/report-failure";
import type { Viewpoint } from "@/scene/types";

const MOST_BYTES = 4 * 1024 * 1024,
  // About 1 MB of speech in the usual recorder formats, well under the limit.
  MOST_SECONDS = 180;

/** Records from the microphone in the browser. Nothing is sent until it stops. */
export function Recorder({
  disabled,
  onDone,
  onProblem,
  children = "Record",
  className,
  label,
}: {
  disabled: boolean;
  onDone: (audio: Blob) => void;
  onProblem: (message: string) => void;
  /** What the button says before recording. */
  children?: ReactNode;
  className?: string;
  label?: string;
}) {
  const recorder = useRef<MediaRecorder | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => () => recorder.current?.stream.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    if (seconds === null) return;
    if (seconds >= MOST_SECONDS) {
      recorder.current?.stop();
      return;
    }
    const tick = setTimeout(() => setSeconds(seconds + 1), 1000);
    return () => clearTimeout(tick);
  }, [seconds]);
  if (typeof MediaRecorder === "undefined") return null;
  if (seconds !== null)
    return (
      <button className="primary" onClick={() => recorder.current?.stop()}>
        Stop and save, {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </button>
    );
  return (
    <button
      className={className}
      aria-label={label}
      disabled={disabled}
      onClick={async () => {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          onProblem("Allow the microphone to record here, or choose an audio file.");
          return;
        }
        const chunks: Blob[] = [];
        const next = new MediaRecorder(stream);
        next.ondataavailable = (e) => e.data.size && chunks.push(e.data);
        next.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          recorder.current = null;
          setSeconds(null);
          if (chunks.length) onDone(new Blob(chunks, { type: next.mimeType || chunks[0].type }));
        };
        recorder.current = next;
        next.start();
        setSeconds(0);
      }}
    >
      {children}
    </button>
  );
}

type Room = { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };

/**
 * Keeps a recording at the spot in view. Resolves to whether it was kept; the
 * message says what happened either way.
 */
export function useSaveRecording(
  room: Room,
  capture: () => Viewpoint | null,
) {
  const upload = useAction(api.voiceProvider.upload);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const save = useCallback(
    async (audio: Blob, type: string, name: string) => {
      // A recorder names its codec too, as in audio/webm;codecs=opus.
      const mime = type.split(";")[0].trim();
      if (audio.size > MOST_BYTES) {
        setMessage("Choose a file under 4 MB.");
        return false;
      }
      const viewpoint = capture();
      if (!viewpoint) {
        setMessage("Click a spot in the room first.");
        return false;
      }
      setBusy(true);
      try {
        await upload({
          ...room,
          ...viewpoint,
          bytes: await audio.arrayBuffer(),
          mime,
          name,
        });
        setMessage("Recording saved.");
        return true;
      } catch (error) {
        if (!(error instanceof ConvexError))
          reportFailure("upload.failed", "save");
        setMessage(
          "Could not save this recording. Choose an MP3, WAV, M4A, OGG or WebM file.",
        );
        return false;
      } finally {
        setBusy(false);
      }
    },
    [room, capture, upload],
  );
  return { save, busy, message, setMessage };
}

