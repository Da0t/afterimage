"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useConvexAuth, useQuery } from "convex/react";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { sceneFileName } from "../../../convex/lib/files";
import {
  useRoom,
  useRoomState,
  useVersions,
  type Shown,
  type Version,
} from "../room/room-context";
import { dropOldCopies, fetchFile, forgetCopies } from "../scenes/files";
import { titleOf } from "./eras";

/** As long as the fade in room.css. */
const FADE_MS = 220;

/**
 * Puts the scene of the chosen time on screen. The stops themselves are part of
 * the line of years, in memories/years.tsx.
 */
export default function Timeline() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const room = useRoom();
  const versions = useVersions();
  const version = versions?.find(({ _id }) => _id === room?.versionId);
  const signedOut = !isLoading && !isAuthenticated;
  useEffect(() => {
    if (signedOut) void forgetCopies();
  }, [signedOut]);

  const workspaceId = room?.workspaceId;
  const behindMemories = useQuery(
    api.evidence.files,
    workspaceId ? { workspaceId } : "skip",
  );
  const files =
    behindMemories &&
    versions
      ?.flatMap(({ scene, photos }) => [...(scene ? [scene] : []), ...photos])
      .map(({ assetId }) => assetId)
      .concat(behindMemories)
      .join();
  useEffect(() => {
    if (workspaceId && files !== undefined)
      dropOldCopies(workspaceId, files.split(",")).catch(() => {});
  }, [workspaceId, files]);

  if (signedOut || room === null) return <Lounge />;
  if (!room || !version) return null;
  return <SceneOnScreen workspaceId={room.workspaceId} version={version} />;
}

function Lounge() {
  const { file, showStudy, setShown, photoRooms } = useRoomState();
  // A room someone made here may be about to open instead.
  const waiting = !photoRooms.restored || !!photoRooms.opening;
  useEffect(() => {
    if (file || waiting) return;
    showStudy();
    setShown(null);
  }, [file, waiting, showStudy, setShown]);
  return null;
}

function SceneOnScreen({
  workspaceId,
  version,
}: {
  workspaceId: Id<"workspaces">;
  version: Version;
}) {
  const { file, open, showStudy, shown, setShown, choice, choose } =
    useRoomState();
  const { getAccessToken } = useAccessToken();
  const [progress, setProgress] = useState(0),
    [failed, setFailed] = useState(false),
    [attempt, setAttempt] = useState(0);

  // Someone else's edits to the words must not open the scene again.
  const latest = useRef(version);
  useEffect(() => {
    latest.current = version;
  });
  const photoUrl = useRef("");
  useEffect(() => () => URL.revokeObjectURL(photoUrl.current), []);
  const { _id: versionId } = version;
  const sceneId = version.scene?.assetId;
  const previewing = !!file;

  const show = useCallback(
    async (signal: AbortSignal): Promise<Shown> => {
      const { scene, startView, transform, photos } = latest.current;
      if (!scene) {
        showStudy();
        return versionId;
      }
      const faded = new Promise((done) => setTimeout(done, FADE_MS));
      const blob = await fetchFile({ workspaceId, ...scene }, getAccessToken, {
        signal,
        onProgress: setProgress,
      });
      await faded;
      if (signal.aborted) return "opening";
      const file = new File([blob], sceneFileName(scene.contentType));
      const options = {
        saved: true,
        arrangement:
          startView && transform ? { startView, transform } : undefined,
      };
      if (await open(file, options)) return versionId;
      // A photo of the place stands in, and is only fetched when it is needed.
      if (!photos.length || signal.aborted) return "opening";
      const photo = await fetchFile(
        { workspaceId, ...photos[0] },
        getAccessToken,
        { signal },
      );
      if (signal.aborted) return "opening";
      URL.revokeObjectURL(photoUrl.current);
      photoUrl.current = URL.createObjectURL(photo);
      await open(file, { ...options, photo: photoUrl.current });
      return "photo";
    },
    [workspaceId, versionId, getAccessToken, open, showStudy],
  );
  useEffect(() => {
    if (previewing) return;
    setShown("opening");
    const stop = new AbortController();
    show(stop.signal)
      .catch((): Shown => "opening")
      .then((opened) => {
        if (stop.signal.aborted) return;
        setShown(opened);
        setFailed(opened !== versionId);
      });
    return () => {
      stop.abort();
      // Also hides a private scene when access to the room was lost.
      setShown("opening");
      setProgress(0);
      setFailed(false);
    };
  }, [versionId, sceneId, previewing, attempt, show, setShown]);

  // Without this, a member would be moved when the owner changes where the room opens.
  useEffect(() => {
    if (!choice.versionId) choose({ workspaceId, versionId });
  }, [choice, choose, workspaceId, versionId]);

  if (previewing || shown === versionId) return null;
  return failed ? (
    <p role="alert" className="room-note">
      {titleOf(version)} could not open. Its memories are still here.
      <button onClick={() => setAttempt(attempt + 1)}>Try again</button>
    </p>
  ) : (
    <p role="status" className="room-note">
      Opening {titleOf(version)}…{" "}
      {progress > 0 && progress < 1 && `${Math.floor(progress * 100)}%`}
    </p>
  );
}
