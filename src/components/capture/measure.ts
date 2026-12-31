import type { PhotoFacts } from "../../../convex/lib/capture";
import { sha256 } from "../../../convex/lib/files";
import { grayOf, lookOf, sharpnessOf } from "./pixels";
import { takenAt } from "./taken-at";

/** The size at which sharpness is compared, also in the reconstruction script. */
const COMPARED_SIDE = 640;

/** Measures one photo on this device. The photo itself goes nowhere. */
export async function measurePhoto(file: File): Promise<PhotoFacts> {
  const bytes = await file.arrayBuffer();
  const facts = {
    name: file.name.slice(-200),
    sha256: await sha256(bytes),
    takenAt: takenAt(new Uint8Array(bytes)),
  };
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    // Most browsers cannot open HEIC. Its date can still be read.
    return facts;
  }
  try {
    const { width, height } = image;
    const scale = Math.min(1, COMPARED_SIDE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) return { ...facts, width, height };
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    const gray = grayOf(data, canvas.width, canvas.height);
    return {
      ...facts,
      width,
      height,
      look: lookOf(gray),
      sharpness: Math.round(sharpnessOf(gray) * 10) / 10,
    };
  } finally {
    image.close();
  }
}
