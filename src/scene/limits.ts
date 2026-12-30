export const MAX_FILE_BYTES = 150 * 1024 * 1024;
export function validateScene(file: {
  name: string;
  size: number;
}): string | null {
  if (!/(\.spz|\.room\.json)$/i.test(file.name))
    return "Choose an SPZ or room JSON scene file.";
  if (!file.size) return "This file is empty.";
  if (file.size > MAX_FILE_BYTES) return "Choose a scene smaller than 150 MB.";
  return null;
}
/** The starting camera the reconstruction script writes beside a scene. */
export const isViewFile = (file: { name: string }) =>
  /(^|[-_. ])view\.json$/i.test(file.name);
