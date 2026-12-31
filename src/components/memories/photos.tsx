"use client";
import type { ReactNode } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { MAX_PHOTOS_PER_MEMORY } from "../../../convex/lib/files";
import { sendFile, tooLarge, type GetToken } from "../scenes/files";

/** Sends photos one after the other, exactly as they are. */
export async function sendPhotos(
  workspaceId: Id<"workspaces">,
  photos: File[],
  getToken: GetToken,
) {
  const ids: Id<"assets">[] = [];
  for (const photo of photos)
    ids.push(await sendFile(workspaceId, "photo", photo, getToken));
  return ids;
}

/** A button that opens the photo picker. Refuses what the room cannot take. */
export function ChoosePhotos({
  already,
  disabled,
  onChoose,
  onProblem,
  children,
}: {
  /** How many the memory has. */
  already: number;
  disabled?: boolean;
  onChoose: (photos: File[]) => void;
  onProblem: (problem: string) => void;
  children: ReactNode;
}) {
  return (
    <label className="button quiet choose-photos" data-disabled={disabled}>
      {children}
      <input
        type="file"
        accept="image/jpeg,image/png"
        multiple
        disabled={disabled}
        onChange={(e) => {
          const chosen = Array.from(e.target.files ?? []);
          // Choosing the same file again must count as a change.
          e.target.value = "";
          if (!chosen.length) return;
          const problem =
            already + chosen.length > MAX_PHOTOS_PER_MEMORY
              ? `A memory can hold ${MAX_PHOTOS_PER_MEMORY} photos.`
              : (chosen.map((file) => tooLarge("photo", file)).find(Boolean) ??
                "");
          onProblem(problem);
          if (!problem) onChoose(chosen);
        }}
      />
    </label>
  );
}
