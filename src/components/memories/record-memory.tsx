"use client";
import type { Id } from "../../../convex/_generated/dataModel";
import { useRoomState } from "../room/room-context";
import { Recorder, useSaveRecording } from "../recorder";

/**
 * Says a memory out loud at the spot in view, next to writing one. When it is
 * kept, the panel opens on it, where it can be heard and written down.
 */
export default function RecordMemory({
  room,
  disabled,
}: {
  room: { workspaceId: Id<"workspaces">; versionId: Id<"worldVersions"> };
  disabled: boolean;
}) {
  const { capture, openPanel } = useRoomState();
  const { save, busy, message, setMessage } = useSaveRecording(room, capture);
  const show = () => {
    openPanel("find");
    // The panel draws first, then its recordings come into view.
    requestAnimationFrame(() =>
      document
        .getElementById("recordings")
        ?.scrollIntoView({ block: "start", behavior: "smooth" }),
    );
  };
  return (
    <>
      <Recorder
        label="Record a memory"
        disabled={disabled || busy}
        onProblem={setMessage}
        onDone={async (audio) => {
          const kept = await save(
            audio,
            audio.type,
            `Recording ${new Date().toLocaleString()}`,
          );
          if (kept) {
            setMessage("");
            show();
          }
        }}
      >
        {busy ? (
          "Saving…"
        ) : (
          <>
            Record <span>&nbsp;a memory</span>
          </>
        )}
      </Recorder>
      {message && (
        <p role="alert" className="record-problem">
          {message}
        </p>
      )}
    </>
  );
}
