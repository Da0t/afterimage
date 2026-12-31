"use client";
import { useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { useAuth } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../convex/_generated/api";
import { reportFailure } from "@/lib/report-failure";
import type { Viewpoint } from "@/scene/types";
import type { Id } from "../../convex/_generated/dataModel";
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
  return (
    <details className="history">
      <summary>Voice recordings</summary>
      <p>
        Save original audio privately in your room. Transcription shares a
        recording with AssemblyAI only when you choose it.
      </p>
      <label>
        Audio file under 4 MB
        <input
          type="file"
          disabled={busy}
          accept="audio/mpeg,audio/wav,audio/mp4,audio/ogg,audio/webm"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            if (file.size > 4 * 1024 * 1024) {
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
                bytes: await file.arrayBuffer(),
                mime: file.type,
                name: file.name,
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
          }}
        />
      </label>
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
