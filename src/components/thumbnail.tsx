"use client";
import Image from "next/image";
import { useEffect, useState } from "react";

/** A small picture of a file that is only on this device. */
export default function Thumbnail({ photo }: { photo: File }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const made = URL.createObjectURL(photo);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- An address must be made and freed together.
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [photo]);
  return url ? (
    <Image
      unoptimized
      className="thumbnail"
      src={url}
      alt={photo.name}
      width={96}
      height={72}
    />
  ) : (
    <span className="thumbnail" />
  );
}
