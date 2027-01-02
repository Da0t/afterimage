"use client";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
import FileButton from "./file-button";
import { Recorder, useSaveRecording } from "./recorder";
import type { Viewpoint } from "@/scene/types";
import type { Id } from "../../convex/_generated/dataModel";
/** What is happening to a recording, where that is worth a line. */
const progressOf: Record<string, string> = {
  queued: "Waiting to be written down.",
  submitting: "Being written down.",
  processing: "Being written down.",
  failed: "This could not be written down.",
  blocked: "Writing this down was stopped.",
};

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
  const transcribe = useMutation(api.voice.transcribe),
    edit = useMutation(api.voice.editTranscript);
  const saving = useSaveRecording(room, capture);
  const { save, message, setMessage } = saving;
  const [sending, setSending] = useState(false);
  const busy = saving.busy || sending;
  return (
    <section className="arrivals" id="recordings">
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
                          setSending(true);
                          try {
                            await transcribe({ id: record._id, consent: true });
                            setMessage("Sent to be written down.");
                          } catch {
                            setMessage(
                              "This recording could not be sent. Try again later.",
                            );
                          } finally {
                            setSending(false);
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
