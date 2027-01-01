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
