import { z } from "zod";

/** Quote a literal path for the Mac/Linux shell. Never execute user input here. */
function pathArgument(value: string) {
  const path = value.trim();
  if (!path || path.length > 4096 || /[\x00-\x1f\x7f]/.test(value))
    throw new Error("Enter a folder path on one line.");
  if (!path.startsWith("/")) throw new Error("Use an absolute folder path, starting with /.");
  return "'" + path.replaceAll("'", "'\\''") + "'";
}
export function reconstructionCommand(photos: string, output: string, detail = false) {
  if (photos.trim().replace(/\/+$/, "") === output.trim().replace(/\/+$/, ""))
    throw new Error("Choose a new output folder, separate from your photos.");
  return `.venv-reconstruction/bin/python scripts/reconstruct_room.py ${pathArgument(photos)} ${pathArgument(output)} --splats --splat-steps ${detail ? 7000 : 1000} --splat-resolution ${detail ? 1200 : 800} --splat-minutes ${detail ? 15 : 6}`;
}

const text = z.string().max(2000);
export const reconstructionReport = z.object({
  summary: z.object({
    usedPhotos: z.number().int().min(0).max(100),
    totalPhotos: z.number().int().min(1).max(100),
    verdict: z.enum(["good", "partial", "weak", "single photo"]),
    advice: z.array(text).max(30),
    directionsPhotographedPercent: z.number().int().min(0).max(100).optional(),
  }),
  photos: z.array(z.object({
    photo: z.string().max(255), used: z.boolean(), reason: text.optional(),
  })).min(1).max(100),
  splat: z.object({
    status: z.enum(["ready", "blocked", "failed"]),
    detail: text,
    steps: z.number().int().min(0).max(1_000_000).optional(),
    splats: z.number().int().min(0).max(10_000_000).optional(),
  }).optional(),
}).superRefine(({ summary, photos }, ctx) => {
  if (summary.totalPhotos !== photos.length ||
      summary.usedPhotos !== photos.filter((photo) => photo.used).length)
    ctx.addIssue({ code: "custom", message: "Photo counts do not match the report." });
});
export type ReconstructionReport = z.infer<typeof reconstructionReport>;
