"use client";
import Image from "next/image";
import { useEffect, useState } from "react";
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
    <section>
      <label className="upload">
        Reference photos
        <input
          type="file"
          accept="image/jpeg,image/png"
          multiple
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            choose(files);
          }}
        />
      </label>
      <p className="hint">
        Up to three, to compare with the room beside them. They stay on this
        device and do not change the room.
      </p>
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
    </section>
  );
}
