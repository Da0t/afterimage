import type { ReconstructionReport } from "./reconstruction";
export type LocalBuild = {
  id: string;
  status: "uploading" | "starting" | "running" | "ready" | "failed" | "cancelled";
  message?: string;
  quality: "preview" | "balanced" | "detail";
  created: number;
  photoCount: number;
  files: { name: string; size: number }[];
  uploaded: number;
  progress: { stage?: string; elapsedSeconds?: number; photosDone?: number; photosTotal?: number;
    pairsDone?: number; pairsTotal?: number; exports?: number; steps?: number; totalSteps?: number } | null;
  report: ReconstructionReport | null;
  hasSplats: boolean;
};
export async function buildRequest(path: string, init?: RequestInit) {
  const response = await fetch("/api/local-build" + path, { ...init, cache: "no-store" });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new Error(error?.error ?? "The local builder could not be reached.");
  }
  return response;
}
export async function generatedFiles(id: string) {
  const scene = await buildRequest(`/${id}/files/scene`);
  const disposition = scene.headers.get("content-disposition") ?? "";
  const name = disposition.includes("room.spz") ? "room.spz" : "room.room.json";
  const files = [new File([await scene.blob()], name)];
  const view = await fetch(`/api/local-build/${id}/files/view`, { cache: "no-store" });
  if (view.ok) files.push(new File([await view.blob()], "view.json", { type: "application/json" }));
  return files;
}

/** Rough total time. Matching measured at about 15 seconds per photo on a laptop; training stops at its preset limit. */
const trainingMinutes: Record<string, number> = { preview: 6, balanced: 15, detail: 20 };
export function estimate(photos: number, quality: string) {
  if (photos < 8) return "usually under a minute";
  const matching = photos / 4, limit = trainingMinutes[quality] ?? 15;
  const low = Math.max(5, Math.round((matching * 0.7 + limit * 0.6) / 5) * 5), high = Math.min(45, Math.round((matching * 1.3 + limit) / 5) * 5 + 5);
  return high >= 45 ? `may take the full 45 minutes; choose fewer photos or Quick preview, then Improve room quality` : `usually ${low} to ${high} minutes`;
}
