"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { useAccessToken } from "@workos-inc/authkit-nextjs/components";
import type { Id } from "../../../convex/_generated/dataModel";
import { fetchFile } from "./files";

/** A private photo. It is fetched when this is drawn, never before. */
export default function KeptPhoto({
  workspaceId,
  photo,
}: {
  workspaceId: Id<"workspaces">;
  photo: { assetId: Id<"assets">; name?: string; sha256: string };
}) {
  const { getAccessToken } = useAccessToken();
  const { assetId, sha256 } = photo;
  const name = photo.name ?? "Photo";
  const [url, setUrl] = useState<string | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    const stop = new AbortController();
    let made: string | undefined;
    fetchFile({ workspaceId, assetId, sha256 }, getAccessToken, {
      signal: stop.signal,
    })
      .then((blob) => {
        if (stop.signal.aborted) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch(() => {
        if (!stop.signal.aborted) setFailed(true);
      });
    return () => {
      stop.abort();
      if (made) URL.revokeObjectURL(made);
    };
  }, [workspaceId, assetId, sha256, getAccessToken]);
  return (
    <figure>
      {url ? (
        <Image unoptimized src={url} alt={name} width={352} height={264} />
      ) : (
        <p role="status" className="hint">
          {failed ? "This photo could not open." : "Opening the photo…"}
        </p>
      )}
      <figcaption>{name}</figcaption>
    </figure>
  );
}
