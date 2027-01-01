"use client";
import { useEffect, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
import { reportFailure } from "@/lib/report-failure";
import FileButton from "./file-button";
import type { Viewpoint } from "@/scene/types";
import type { Id } from "../../convex/_generated/dataModel";
const MOST_BYTES = 4 * 1024 * 1024,
  // About 1 MB of speech in the usual recorder formats, well under the limit.
  MOST_SECONDS = 180;

/** What is happening to a recording, where that is worth a line. */
const progressOf: Record<string, string> = {
  queued: "Waiting to be written down.",
  submitting: "Being written down.",
  processing: "Being written down.",
  failed: "This could not be written down.",
  blocked: "Writing this down was stopped.",
};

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
      <button className="primary" onClick={() => recorder.current?.stop()}>
        Stop and save, {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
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
      Record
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
      setMessage("Click a spot in the room first.");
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
      setMessage("Recording saved.");
    } catch (error) {
      if (!(error instanceof ConvexError))
        reportFailure("upload.failed", "save");
      setMessage(
        "Could not save this recording. Choose an MP3, WAV, M4A, OGG or WebM file.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="arrivals">
      <h3>Recordings</h3>
      <p className="hint">
        Say what you remember here, or add an audio file under 4 MB. Only people
        in this room can listen.
      </p>
      <div className="actions">
        <Recorder
          disabled={busy}
          onDone={(blob) =>
            save(blob, blob.type, `Recording ${new Date().toLocaleString()}`)
          }
          onProblem={setMessage}
        />
        <FileButton
          label="Audio file under 4 MB"
          accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm"
          disabled={busy}
          onChoose={([file]) => void save(file, file.type, file.name)}
        >
          Add an audio file
        </FileButton>
      </div>
      <p role="status">{message}</p>
      {!!records?.items.length && (
        <>
          {!records.configured && (
            <p className="hint">
              Recordings cannot be turned into text in this copy yet.
            </p>
          )}
          <ul>
            {records.items.map((record) => (
              <li key={record._id}>
                <div className="arrival">
                  <h4>{record.name}</h4>
                  {record.camera && record.target && record.position && (
                    <button
                      className="quiet"
                      onClick={() =>
                        focus({
                          camera: record.camera!,
                          target: record.target!,
                          position: record.position!,
                        })
                      }
                    >
                      Go there
                    </button>
                  )}
                </div>
                <audio
                  controls
                  preload="none"
                  src={`/api/recordings/${record._id}`}
                  aria-label={record.name}
                />
                {progressOf[record.status] && (
                  <p className="hint">{progressOf[record.status]}</p>
                )}
                {record.error && <p className="problem">{record.error}</p>}
                {record.originalTranscript !== undefined && (
                  <Transcript
                    key={record.editedTranscript ?? record.originalTranscript}
                    original={record.originalTranscript}
                    text={record.editedTranscript ?? record.originalTranscript}
                    onSave={async (text) => {
                      try {
                        await edit({ id: record._id, text });
                        setMessage("Your wording is saved.");
                      } catch {
                        setMessage("Could not save your wording.");
                      }
                    }}
                  />
                )}
                  {record.author === user?.id &&
                    records.configured &&
                    ["stored", "blocked"].includes(record.status) && (
                      <button
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await transcribe({ id: record._id, consent: true });
                            setMessage("Sent to be written down.");
                          } catch {
                            setMessage(
                              "This recording could not be sent. Try again later.",
                            );
                          } finally {
                            setBusy(false);
                          }
                        }}
                      >
                        {record.status === "stored"
                          ? "Send to AssemblyAI for text"
                          : "Try again with AssemblyAI"}
                      </button>
                    )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

/** What was said, which people can put right. The first version stays readable. */
function Transcript({
  original,
  text,
  onSave,
}: {
  original: string;
  text: string;
  onSave: (text: string) => Promise<void>;
}) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void onSave(String(new FormData(e.currentTarget).get("text") ?? ""));
      }}
    >
      <label>
        What was said
        <textarea name="text" maxLength={20000} defaultValue={text} />
      </label>
      {original !== text && (
        <p className="hint">First written down as: {original}</p>
      )}
      <button>Save wording</button>
    </form>
  );
}
