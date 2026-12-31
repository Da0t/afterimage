"use client";
import { useState } from "react";
import { useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { reportFailure } from "@/lib/report-failure";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { MAX_PHOTOS_PER_SCENE } from "../../../convex/lib/files";
import { useRoomState } from "../room/room-context";
import { FileProblem, sendFile, sizeOf, tooLarge } from "./files";

/** The words to show for a failure. Only expected refusals explain themselves. */
export function reasonFor(error: unknown, otherwise: string) {
  if (error instanceof FileProblem) return error.message;
  if (error instanceof ConvexError && typeof error.data === "string")
    return error.data;
  return otherwise;
}

/** Turns the file someone is looking at into a scene of their room. */
export default function KeepScene({
  workspaceId,
  file,
}: {
  workspaceId: Id<"workspaces">;
  file: File;
}) {
  const { arrangement, choose, closeFile, mode, status, openPanel } =
    useRoomState();
  const { getAccessToken } = useAccessToken();
  const add = useMutation(api.worlds.addVersion);
  const [date, setDate] = useState(""),
    [name, setName] = useState(""),
    // Point files say how many photos they came from.
    [made, setMade] = useState(mode === "points" ? status : ""),
    [photos, setPhotos] = useState<File[]>([]),
    [sending, setSending] = useState<string | null>(null),
    [problem, setProblem] = useState("");
  const refused = tooLarge("scene", file);
  if (refused)
    return (
      <section>
        <h3>Keep this scene in the room</h3>
        <p className="hint">
          {refused} Export a smaller version to keep it here.
        </p>
      </section>
    );

  async function keep() {
    const placed = arrangement();
    if (!placed) return;
    setProblem("");
    try {
      const all = [
        ...photos.map((photo) => ({ kind: "photo" as const, file: photo })),
        { kind: "scene" as const, file },
      ];
      const total = all.reduce((sum, item) => sum + item.file.size, 0);
      let before = 0;
      const ids: Id<"assets">[] = [];
      for (const item of all) {
        const sent = before;
        const show = (part: number) =>
          setSending(
            `Sending… ${Math.floor((100 * (sent + part * item.file.size)) / total)}%`,
          );
        show(0);
        ids.push(
          await sendFile(
            workspaceId,
            item.kind,
            item.file,
            getAccessToken,
            show,
          ),
        );
        before += item.file.size;
      }
      setSending("Saving…");
      const versionId = await add({
        workspaceId,
        sceneAssetId: ids.pop()!,
        photoAssetIds: ids,
        approximateDate: date,
        name: name || undefined,
        provenance: made || undefined,
        startView: placed.startView,
        transform: placed.transform,
      });
      choose({ workspaceId, versionId });
      closeFile();
      openPanel(null);
    } catch (error) {
      if (!(error instanceof FileProblem) && !(error instanceof ConvexError))
        reportFailure("upload.failed", "save");
      setProblem(
        reasonFor(error, "Could not keep this scene. It is still open here."),
      );
      setSending(null);
    }
  }

  return (
    <form
      className="scene-form"
      onSubmit={(e) => {
        e.preventDefault();
        void keep();
      }}
    >
      <h3>Keep this scene in the room</h3>
      <p className="hint">
        Then you can write memories in it. Only people in this room can open it.
      </p>
      <label>
        When did the room look like this?
        <input
          required
          maxLength={100}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          placeholder="Summer 1998, or a guess"
        />
      </label>
      <label>
        A name, if it has one
        <input
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Before the move"
        />
      </label>
      <label>
        How it was made, if you know
        <input
          maxLength={200}
          value={made}
          onChange={(e) => setMade(e.target.value)}
          placeholder="Scanned with a phone"
        />
      </label>
      <label className="upload">
        Photos it was made from
        <input
          type="file"
          accept="image/jpeg,image/png"
          multiple
          onChange={(e) => {
            const chosen = Array.from(e.target.files ?? []);
            const large = chosen.map((photo) => tooLarge("photo", photo));
            const wrong =
              chosen.length > MAX_PHOTOS_PER_SCENE
                ? `Choose up to ${MAX_PHOTOS_PER_SCENE} photos.`
                : large.find(Boolean);
            setProblem(wrong ?? "");
            setPhotos(wrong ? [] : chosen);
            if (wrong) e.target.value = "";
          }}
        />
      </label>
      <p className="hint">
        Optional, up to {MAX_PHOTOS_PER_SCENE}. They are kept exactly as they
        are, so people can compare them with the scene.
      </p>
      {problem && (
        <p role="alert" className="problem">
          {problem}
        </p>
      )}
      <div className="actions">
        <button className="primary" disabled={!!sending || !date.trim()}>
          {sending ? "Keeping…" : `Keep it (${sizeOf(file.size)})`}
        </button>
        <p role="status" className="hint">
          {sending}
        </p>
      </div>
    </form>
  );
}
