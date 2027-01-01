"use client";
import { useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
import { reportFailure } from "@/lib/report-failure";
import type { Viewpoint } from "@/scene/types";
import type { Id } from "../../convex/_generated/dataModel";
const MOST_BYTES = 4 * 1024 * 1024,
  // About 1 MB of speech in the usual recorder formats, well under the limit.
  MOST_SECONDS = 180;

/** Records from the microphone in the browser. Nothing is sent until it stops. */
function Recorder({
  disabled,
  onDone,
  onProblem,
}: {
  disabled: boolean;
  onDone: (audio: Blob) => void;
  onProblem: (message: string) => void;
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
      <button className="primary recording" onClick={() => recorder.current?.stop()}>
        Stop and save ({Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")})
      </button>
    );
  return (
    <button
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
      Record a memory
    </button>
  );
}

export default function VoiceNotes({
  room,
  capture,
  focus,
}: {
  capture: () => Viewpoint | null;
  focus: (view: Viewpoint) => void;
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
}) {
  const { user } = useAuth();
  const records = useQuery(api.voice.list, room);
  const upload = useAction(api.voiceProvider.upload),
    transcribe = useMutation(api.voice.transcribe),
    edit = useMutation(api.voice.editTranscript);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  async function save(audio: Blob, type: string, name: string) {
    // A recorder names its codec too, as in audio/webm;codecs=opus.
    const mime = type.split(";")[0].trim();
    if (audio.size > MOST_BYTES) {
      setMessage("Choose a file under 4 MB.");
      return;
    }
    const viewpoint = capture();
    if (!viewpoint) {
      setMessage("Choose a point in the room first.");
      return;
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
      setMessage("Original recording saved.");
    } catch (error) {
      if (!(error instanceof ConvexError))
        reportFailure("upload.failed", "save");
      setMessage(
        "Could not save this recording. Check file type and room access.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="history">
      <summary>Voice recordings</summary>
      <p>
        Say what you remember at this spot, or choose an audio file. It is kept privately in your room. Transcription shares a
        recording with AssemblyAI only when you choose it.
      </p>
      <label>
        Audio file under 4 MB
        <input
          type="file"
          disabled={busy}
          accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void save(file, file.type, file.name);
          }}
        />
      </label>
      <Recorder disabled={busy} onDone={(blob) => save(blob, blob.type, `Recording ${new Date().toLocaleString()}`)} onProblem={setMessage} />
      {!records?.configured && (
        <p>
          Transcription needs the free AssemblyAI account setup. Original
          recordings remain available.
        </p>
      )}
      <ul>
        {records?.items.map((record) => (
          <li key={record._id}>
            <p>{record.name}</p>
            {record.camera && record.target && record.position && (
              <button
                onClick={() =>
                  focus({
                    camera: record.camera!,
                    target: record.target!,
                    position: record.position!,
                  })
                }
              >
                Go to recording
              </button>
            )}
            <audio
              controls
              preload="none"
              src={`/api/recordings/${record._id}`}
              aria-label={record.name}
            />
            <p>{record.status}</p>
            {record.error && <p>{record.error}</p>}
            {record.author === user?.id &&
              records.configured &&
              ["stored", "blocked"].includes(record.status) && (
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await transcribe({ id: record._id, consent: true });
                      setMessage("Approved for transcription.");
                    } catch {
                      setMessage(
                        "Transcription cannot start. Check the account or previous operation.",
                      );
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {record.status === "stored"
                    ? "Send to AssemblyAI for transcription"
                    : "Resume transcription"}
                </button>
              )}
            {record.originalTranscript !== undefined && (
              <>
                <details>
                  <summary>Original transcript</summary>
                  <p>{record.originalTranscript}</p>
                </details>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const text = String(
                      new FormData(e.currentTarget).get("text") ?? "",
                    );
                    try {
                      await edit({ id: record._id, text });
                      setMessage(
                        "Transcript correction saved. Original preserved.",
                      );
                    } catch {
                      setMessage("Could not save transcript correction.");
                    }
                  }}
                >
                  <label>
                    Editable transcript
                    <textarea
                      key={record.editedTranscript ?? record.originalTranscript}
                      name="text"
                      maxLength={20000}
                      defaultValue={
                        record.editedTranscript ?? record.originalTranscript
                      }
                    />
                  </label>
                  <button>Save transcript correction</button>
                </form>
              </>
            )}
          </li>
        ))}
      </ul>
      <p role="status">{message}</p>
    </details>
  );
}
