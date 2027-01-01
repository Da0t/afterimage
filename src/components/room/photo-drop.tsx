"use client";
import { useRef, useState } from "react";
import { photoToRoom, stageText, type PhotoRoomStage } from "@/lib/photo-room";
import { useRoomState } from "./room-context";

/** Drop or choose one photo; it opens as a room a moment later. Works on any device. */
export default function PhotoDrop() {
  const { openFiles, openPanel } = useRoomState();
  const [stage, setStage] = useState<PhotoRoomStage | null>(null);
  const [problem, setProblem] = useState("");
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function make(photo: File | undefined) {
    if (!photo || stage) return;
    setProblem("");
    if (!/^image\//.test(photo.type) && !/\.(jpe?g|png|webp|heic|heif)$/i.test(photo.name)) {
      setProblem("That isn't a photo. Choose a JPG or PNG picture of a room.");
      return;
    }
    try {
      const files = await photoToRoom(photo, setStage);
      openFiles(files);
      // Show the new room itself; its caption offers keeping it or another photo.
      openPanel(null);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setStage(null);
    }
  }

  return (
    <div className="photo-drop">
      <button
        type="button"
        className="drop-zone"
        data-over={over}
        disabled={!!stage}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); void make(e.dataTransfer.files[0]); }}
      >
        <strong>{stage ? stageText[stage] : "Choose a photo of a room"}</strong>
        <span>{stage ? "This takes a few seconds." : "or drop it here. An old family picture works."}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="Choose a photo of a room"
        hidden
        onChange={(e) => { const photo = e.target.files?.[0]; e.target.value = ""; void make(photo); }}
      />
      {stage && <progress aria-label="Making your room" />}
      {problem && <p role="alert" className="problem">{problem}</p>}
      <p className="hint">Your photo stays on this device. It becomes a room you can look around in; parts the camera never saw stay dark.</p>
    </div>
  );
}
