import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile, rename, readdir, stat, rm, statfs, cp } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { z } from "zod";
import { reconstructionReport } from "@/lib/reconstruction";

export const MAX_PHOTO = 32 * 1024 * 1024;
/** Fewer photos than this become a room from one photo; must match SINGLE_BELOW in local_build_worker.py. */
export const SINGLE_BELOW = 8;
export const MAX_TOTAL = 512 * 1024 * 1024;
export const manifestSchema = z.object({
  quality: z.enum(["preview", "balanced", "detail"]),
  files: z.array(z.object({
    name: z.string().min(1).max(200).refine((s) => !/[\\/\x00-\x1f]/.test(s)),
    size: z.number().int().min(1).max(MAX_PHOTO),
  })).min(1).max(100),
}).superRefine(({ files }, ctx) => {
  if (files.some((f) => !/\.(jpe?g|png|heic|heif)$/i.test(f.name)) || files.reduce((n, f) => n + f.size, 0) > MAX_TOTAL)
    ctx.addIssue({ code: "custom", message: "Choose supported photos, up to 512 MB in total." });
});
type Manifest = z.infer<typeof manifestSchema>;
type Meta = Manifest & { id: string; owner: string; created: number; started?: number; mode?: "refine"; state: string };
type Worker = { status: string; message?: string; heartbeat?: number; pid?: number };
export class BuildError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
export const buildRoot = () => {
  const root = resolve(/* turbopackIgnore: true */ process.env.AFTERIMAGE_BUILD_ROOT || join(homedir(), ".cache/afterimage/builds"));
  if (root === process.cwd() || root.startsWith(process.cwd() + sep))
    throw new BuildError("Local builds must be stored outside the project.", 503);
  return root;
};
export const ownerHash = (owner: string) => createHash("sha256").update(owner).digest("hex");
const pathOf = (id: string) => {
  if (!z.string().uuid().safeParse(id).success) throw new BuildError("Build not found.", 404);
  return join(buildRoot(), id);
};
const json = async <T>(path: string): Promise<T | null> => {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return null; }
};
async function atomic(path: string, value: unknown) {
  const tmp = path + "." + randomUUID() + ".tmp";
  await writeFile(tmp, JSON.stringify(value), { mode: 0o600 }); await rename(tmp, path);
}
async function metadata(owner: string, id: string) {
  const meta = await json<Meta>(join(pathOf(id), "job.json"));
  if (!meta || meta.owner !== ownerHash(owner)) throw new BuildError("Build not found.", 404);
  return meta;
}
async function jobs() {
  await mkdir(buildRoot(), { recursive: true, mode: 0o700 });
  const names = await readdir(/* turbopackIgnore: true */ buildRoot());
  const entries = await Promise.all(names.filter((id) => z.string().uuid().safeParse(id).success)
    .map((id) => json<Meta>(join(pathOf(id), "job.json"))));
  return entries.filter((m): m is Meta => !!m).sort((a, b) => b.created - a.created);
}
async function state(meta: Meta) {
  const worker = await json<Worker>(join(pathOf(meta.id), "worker.json"));
  if (worker) {
    if (["running", "starting"].includes(worker.status) && worker.pid) {
      try { process.kill(worker.pid, 0); } catch {
        return { status: "failed", message: "The local builder stopped. Your photos are preserved; start a new build." };
      }
    }
    return worker;
  }
  if (meta.state === "starting" && Date.now() - (meta.started ?? meta.created) > 120_000)
    return { status: "failed", message: "The local builder could not start. Try a new build." };
  return { status: meta.state };
}
type LockGlobal = typeof globalThis & { afterimageBuildLock?: Promise<void>; afterimageUploads?: Set<string> };
const shared = globalThis as LockGlobal;
async function exclusive<T>(fn: () => Promise<T>) {
  const before = shared.afterimageBuildLock ?? Promise.resolve();
  let release!: () => void;
  shared.afterimageBuildLock = new Promise<void>((done) => { release = done; });
  await before;
  try { return await fn(); } finally { release(); }
}
export async function createJob(owner: string, manifest: Manifest) {
  return exclusive(async () => {
    manifest = manifestSchema.parse(manifest);
    const existing = await jobs();
    if (existing.filter((m) => m.owner === ownerHash(owner)).length >= 5 || existing.length >= 20)
      throw new BuildError("Remove an older local build before starting another.", 409);
    const disk = await statfs(buildRoot());
    if (disk.bavail * disk.bsize < 1_000_000_000 + manifest.files.reduce((n, f) => n + f.size, 0) * 4)
      throw new BuildError("This computer needs more free disk space before building.", 409);
    const id = randomUUID(), folder = pathOf(id);
    await mkdir(join(folder, "photos"), { recursive: true, mode: 0o700 });
    const meta: Meta = { ...manifest, id, owner: ownerHash(owner), created: Date.now(), state: "uploading" };
    await atomic(join(folder, "job.json"), meta);
    return { id };
  });
}
function storedName(meta: Meta, index: number) {
  const file = meta.files[index];
  if (!Number.isInteger(index) || !file) throw new BuildError("Photo not found.", 404);
  return String(index).padStart(4, "0") + "." + file.name.split(".").at(-1)!.toLowerCase();
}
export async function uploadPhoto(owner: string, id: string, index: number, body: ReadableStream<Uint8Array> | null) {
  const meta = await metadata(owner, id);
  if ((await state(meta)).status !== "uploading") throw new BuildError("This build is not accepting photos.", 409);
  const name = storedName(meta, index), key = id + ":" + index;
  const uploads = shared.afterimageUploads ??= new Set();
  if (uploads.has(key)) throw new BuildError("This photo is already uploading.", 409);
  if (!body) throw new BuildError("Photo data is missing.");
  uploads.add(key);
  const target = join(pathOf(id), "photos", name), partial = target + ".upload";
  let bytes = 0;
  try {
    await rm(partial, { force: true }); // Recover an interrupted server-side upload.
    const limit = new Transform({ transform(chunk, _encoding, next) {
      bytes += chunk.length;
      next(bytes > meta.files[index].size || bytes > MAX_PHOTO ? new BuildError("Photo exceeded its declared size.", 413) : null, chunk);
    } });
    await pipeline(Readable.fromWeb(body as never), limit, createWriteStream(partial, { flags: "wx", mode: 0o600 }));
    if (bytes !== meta.files[index].size) throw new BuildError("The photo upload was incomplete.");
    if ((await metadata(owner, id)).state !== "uploading") throw new BuildError("Build was cancelled.", 409);
    await rename(partial, target);
  } finally { uploads.delete(key); await rm(partial, { force: true }); }
}
export async function startJob(owner: string, id: string) {
  return exclusive(async () => {
    const meta = await metadata(owner, id);
    const current = await state(meta);
    if (["starting", "running", "ready"].includes(current.status)) return; // Idempotent start.
    if (current.status !== "uploading") throw new BuildError("Start a new build with these photos.", 409);
    if ([...(shared.afterimageUploads ?? [])].some((key) => key.startsWith(id + ":")))
      throw new BuildError("Wait for the photo uploads to finish.", 409);
    for (const other of await jobs()) {
      if (other.id !== id && ["starting", "running"].includes((await state(other)).status))
        throw new BuildError("Another room is building on this computer. Wait for it or cancel it first.", 409);
    }
    for (let i = 0; meta.mode !== "refine" && i < meta.files.length; i++) {
      const info = await stat(join(pathOf(id), "photos", storedName(meta, i))).catch(() => null);
      if (!info || info.size !== meta.files[i].size) throw new BuildError("Finish uploading every photo before building.", 409);
    }
    meta.state = "starting"; meta.started = Date.now(); await atomic(join(pathOf(id), "job.json"), meta);
    const python = join(process.cwd(), ".venv-reconstruction", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
    const child = spawn(python, [join(process.cwd(), "scripts/local_build_worker.py"), pathOf(id)], {
      detached: true, stdio: "ignore", shell: false,
      // Only local processing. Provider credentials are not passed to the worker.
      env: { NODE_ENV: "development", ...Object.fromEntries(Object.entries(process.env).filter(([key]) =>
        ["PATH", "HOME", "TMPDIR", "TEMP", "SYSTEMROOT", "SSL_CERT_FILE", "SSL_CERT_DIR", "AFTERIMAGE_CACHE", "AFTERIMAGE_BRUSH"].includes(key))) },
    });
    await new Promise<void>((done, fail) => { child.once("spawn", done); child.once("error", fail); }).catch(async () => {
      meta.state = "failed"; await atomic(join(pathOf(id), "job.json"), meta);
      throw new BuildError("The local builder could not start. Its Python environment needs setup.", 503);
    });
    child.unref();
  });
}
export async function jobStatus(owner: string, id: string) {
  const meta = await metadata(owner, id), folder = pathOf(id), current = await state(meta);
  const progress = await json<{ stage?: string; elapsedSeconds?: number; photosDone?: number; photosTotal?: number; pairsDone?: number; pairsTotal?: number; exports?: number; steps?: number; totalSteps?: number }>(join(folder, "result/progress.json"));
  const raw = await json<unknown>(join(folder, "result/report.json"));
  const parsed = reconstructionReport.safeParse(raw);
  const report = parsed.success ? parsed.data : null;
  if (report) {
    const names = new Map(meta.files.map((f, i) => [storedName(meta, i), f.name]));
    for (const photo of report.photos) photo.photo = names.get(photo.photo) ?? photo.photo;
    report.summary.advice = report.summary.advice.map((advice) => {
      for (const [stored, original] of names) advice = advice.replaceAll(stored, original);
      return advice;
    });
  }
  return { id, status: current.status, message: current.message, quality: meta.quality, created: meta.created,
    photoCount: meta.files.length, files: meta.files, uploaded: (await readdir(join(folder, "photos"))).filter((n) => !n.endsWith(".upload")).length,
    progress: progress ? { stage: progress.stage, elapsedSeconds: progress.elapsedSeconds,
      photosDone: progress.photosDone, photosTotal: progress.photosTotal,
      pairsDone: progress.pairsDone, pairsTotal: progress.pairsTotal, exports: progress.exports, steps: progress.steps, totalSteps: progress.totalSteps } : null,
    report, hasSplats: current.status === "ready" && report?.splat?.status === "ready" && !!await stat(join(folder, "result/room.spz")).catch(() => null) };
}
export async function recentJobs(owner: string) {
  const mine = (await jobs()).filter((meta) => meta.owner === ownerHash(owner));
  return Promise.all(mine.map((meta) => jobStatus(owner, meta.id)));
}
export async function cancelJob(owner: string, id: string) {
  const meta = await metadata(owner, id), current = await state(meta);
  if (["ready", "failed", "cancelled"].includes(current.status)) return;
  await writeFile(join(pathOf(id), "cancel"), "cancel", { mode: 0o600 });
  if (current.status === "uploading") { meta.state = "cancelled"; await atomic(join(pathOf(id), "job.json"), meta); }
}
export async function removeJob(owner: string, id: string) {
  const meta = await metadata(owner, id);
  if (["starting", "running"].includes((await state(meta)).status) || [...(shared.afterimageUploads ?? [])].some((key) => key.startsWith(id + ":")))
    throw new BuildError("Cancel the build and wait for it to stop before removing its files.", 409);
  await rm(pathOf(id), { recursive: true });
}
export async function resultFile(owner: string, id: string, kind: string) {
  const meta = await metadata(owner, id);
  if ((await state(meta)).status !== "ready") throw new BuildError("The room is not ready yet.", 409);
  const folder = join(pathOf(id), "result");
  const names: Record<string, string> = { view: "view.json", report: "report.json", points: "room.room.json" };
  const report = await json<{ splat?: { status?: string } }>(join(folder, "report.json"));
  const name = kind === "scene" && report?.splat?.status === "ready"
    ? await stat(join(folder, "room.spz")).then(() => "room.spz", () => "room.room.json")
    : kind === "scene" ? "room.room.json" : names[kind];
  if (!name) throw new BuildError("File not found.", 404);
  const info = await stat(join(folder, name)).catch(() => null);
  if (!info || info.size > 150 * 1024 * 1024) throw new BuildError("File not found.", 404);
  return { path: join(folder, name), name, size: info.size };
}

/** Reuses only this browser's estimated camera solution; never takes a path from the client. */
export async function refineJob(owner: string, sourceId: string, quality: "balanced" | "detail") {
  const source = await metadata(owner, sourceId);
  if ((await state(source)).status !== "ready") throw new BuildError("Finish the first build before refining it.", 409);
  if (source.files.length < SINGLE_BELOW) throw new BuildError("A room from one photo has no measured photo positions to refine. Build from 8 or more overlapping photos for more detail.", 409);
  const { id } = await createJob(owner, { quality, files: source.files });
  const target = pathOf(id), from = join(pathOf(sourceId), "result"), result = join(target, "result");
  try {
    const meta = await metadata(owner, id); meta.mode = "refine";
    await atomic(join(target, "job.json"), meta);
    await mkdir(result, { recursive: true, mode: 0o700 });
    for (const name of ["images", "sparse-upright"])
      await cp(join(from, name), join(result, name), { recursive: true });
    for (const name of ["room.room.json", "view.json", "sources.json"])
      await cp(join(from, name), join(result, name)).catch((error) => { if (name !== "view.json") throw error; });
    const report = await json<Record<string, unknown>>(join(from, "report.json"));
    if (!report) throw new BuildError("This build has no measured camera report to refine.", 409);
    delete report.splat; await atomic(join(result, "report.json"), report);
    await startJob(owner, id);
    return jobStatus(owner, id);
  } catch (error) { await rm(target, { recursive: true, force: true }); throw error; }
}
