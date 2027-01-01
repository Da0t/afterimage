"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
import { FileRow } from "../file-button";
import { useRoomState } from "./room-context";

/** Local previews only. Nothing is uploaded and the room does not change. */
export default function ReferencePhotos() {
  const { setError } = useRoomState();
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([]);
  useEffect(
    () => () => {
      for (const photo of photos) URL.revokeObjectURL(photo.url);
    },
    [photos],
  );
  function choose(files: File[]) {
    if (
      files.length > 3 ||
      files.some(
        (f) =>
          !["image/jpeg", "image/png"].includes(f.type) ||
          f.size > 10 * 1024 * 1024,
      )
    ) {
      setError("Choose up to 3 JPG or PNG photos, each under 10 MB.");
      return;
    }
    setPhotos(
      files.map((file) => ({
        url: URL.createObjectURL(file),
        name: file.name,
      })),
    );
    setError("");
  }
  return (
    <>
      <FileRow
        label="Reference photos"
        note="Up to 3, shown here beside the room. They stay on this device."
        accept="image/jpeg,image/png"
        multiple
        onChoose={choose}
      >
        Choose
      </FileRow>
      {photos.length > 0 && (
        <div className="reference-photos">
          {photos.map((photo) => (
            <figure key={photo.url}>
              <Image
                unoptimized
                src={photo.url}
                alt={photo.name}
                width={240}
                height={160}
              />
              <figcaption>{photo.name}</figcaption>
            </figure>
          ))}
          <button onClick={() => setPhotos([])}>Clear reference photos</button>
        </div>
      )}
    </>
  );
}
