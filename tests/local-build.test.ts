import { EventEmitter } from "node:events";
import { mkdtemp, readFile, writeFile, mkdir, access, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { estimate } from "../src/lib/local-build";
import { handleLocalBuild } from "@/server/local-build/http";
import { manifestSchema } from "@/server/local-build/jobs";
const mocks = vi.hoisted(() => ({ spawn: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));
let root: string;
const OWNER = "a".repeat(64), OTHER = "b".repeat(64);
const manifest = () => ({ quality: "preview", files: Array.from({ length: 8 }, (_, i) => ({ name: `photo-${i}.jpg`, size: 3 })) });
async function request(parts: string[] = [], method = "GET", body?: unknown, owner = OWNER, origin = "http://localhost:3000") {
  const headers: Record<string, string> = { origin, cookie: `afterimage-local-builder=${owner}` };
  let data: string | undefined;
  if (body !== undefined) { data = typeof body === "string" ? body : JSON.stringify(body); headers["Content-Type"] = "application/json"; }
  return handleLocalBuild(new NextRequest("http://localhost:3000/api/local-build/" + parts.join("/"), { method, headers, body: data }), parts);
}
async function create(owner = OWNER) {
  const response = await request([], "POST", manifest(), owner);
  expect(response.status).toBe(201); return (await response.json()).id as string;
}
async function fill(id: string, owner = OWNER) {
  for (let i = 0; i < 8; i++) expect((await request([id, "photos", String(i)], "PUT", "jpg", owner)).status).toBe(204);
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "afterimage-build-"));
  vi.stubEnv("AFTERIMAGE_BUILD_ROOT", root);
  vi.stubEnv("AFTERIMAGE_LOCAL_RECONSTRUCTION", "true"); vi.stubEnv("NODE_ENV", "development");
  vi.clearAllMocks();
  mocks.spawn.mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), { unref: vi.fn() });
    queueMicrotask(() => child.emit("spawn")); return child;
  });
});
afterEach(async () => { vi.unstubAllEnvs(); await rm(root, { recursive: true, force: true }); });
it("refuses production execution and foreign origins even with the local flag set", async () => {
  vi.stubEnv("NODE_ENV", "production");
  expect(await (await request()).json()).toMatchObject({ available: false });
  expect((await request([], "POST", manifest())).status).toBe(404);
  vi.stubEnv("NODE_ENV", "development");
  expect((await request([], "POST", manifest(), OWNER, "https://elsewhere.example")).status).toBe(403);
  expect(mocks.spawn).not.toHaveBeenCalled();
});
it("keeps uploads and results owned by their browser and rejects path tricks", async () => {
  const id = await create();
  expect((await request([id], "GET", undefined, OTHER)).status).toBe(404);
  expect((await request([id, "photos", "0"], "PUT", "jpg", OTHER)).status).toBe(404);
  expect((await request([".."], "GET")).status).toBe(404);
  const bad = manifest(); bad.files[0].name = "../../private.jpg";
  expect(manifestSchema.safeParse(bad).success).toBe(false);
  expect((await request([], "POST", bad)).status).toBe(400);
  expect(mocks.spawn).not.toHaveBeenCalled();
});
it("rejects oversized/incomplete uploads and never starts a partial set", async () => {
  const id = await create();
  expect((await request([id, "photos", "0"], "PUT", "longer")).status).toBe(413);
  expect((await request([id, "photos", "0"], "PUT", "x")).status).toBe(400);
  expect((await request([id, "start"], "POST")).status).toBe(409);
  await writeFile(join(root, id, "photos/0000.jpg.upload"), "stale");
  expect((await request([id, "photos", "0"], "PUT", "jpg")).status).toBe(204);
  expect((await (await request([id])).json()).uploaded).toBe(1);
  expect(mocks.spawn).not.toHaveBeenCalled();
});
it("spawns only the fixed local worker, starts once, and excludes provider credentials", async () => {
  const id = await create(); await fill(id);
  vi.stubEnv("ASSEMBLYAI_API_KEY", "never-forward-this");
  expect((await request([id, "start"], "POST")).status).toBe(200);
  expect((await request([id, "start"], "POST")).status).toBe(200);
  expect(mocks.spawn).toHaveBeenCalledTimes(1);
  const [binary, args, options] = mocks.spawn.mock.calls[0];
  expect(binary).toContain(".venv-reconstruction");
  expect(args[0]).toMatch(/local_build_worker.py$/);
  expect(args[1]).toBe(join(root, id));
  expect(options).toMatchObject({ detached: true, shell: false, stdio: "ignore" });
  expect(options.env).not.toHaveProperty("ASSEMBLYAI_API_KEY");
  expect((await request([id], "DELETE")).status).toBe(409);
});
it("allows one running room on the computer and uses a cancellation marker", async () => {
  const a = await create(); await fill(a); await request([a, "start"], "POST");
  const b = await create(OTHER); await fill(b, OTHER);
  expect((await request([b, "start"], "POST", undefined, OTHER)).status).toBe(409);
  await request([a, "cancel"], "POST");
  expect(await readFile(join(root, a, "cancel"), "utf8")).toBe("cancel");
  await writeFile(join(root, a, "worker.json"), JSON.stringify({ status: "cancelled" }));
  expect((await request([b, "start"], "POST", undefined, OTHER)).status).toBe(200);
});
it("recovers finished files from disk and streams only whitelisted owned artifacts", async () => {
  const id = await create();
  await mkdir(join(root, id, "result"));
  await writeFile(join(root, id, "worker.json"), JSON.stringify({ status: "ready" }));
  await writeFile(join(root, id, "result/room.spz"), "a-local-scene");
  await writeFile(join(root, id, "result/report.json"), JSON.stringify({
    summary: { usedPhotos: 8, totalPhotos: 8, verdict: "partial", advice: [] },
    photos: manifest().files.map((f, i) => ({ photo: String(i).padStart(4, "0") + ".jpg", used: true })),
    splat: { status: "ready", detail: "complete export" },
  }));
  expect((await (await request([id])).json()).hasSplats).toBe(true);
  const response = await request([id, "files", "scene"]);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("a-local-scene");
  expect((await request([id, "files", "scene"], "GET", undefined, OTHER)).status).toBe(404);
  expect((await request([id, "files", "job.json"])).status).toBe(404);
  expect((await request([id], "DELETE")).status).toBe(204);
  await expect(access(join(root, id))).rejects.toThrow();
});

it("refines an owned finished build from its solved cameras without a second raw-photo upload", async () => {
  const id = await create();
  const result = join(root, id, "result");
  await mkdir(join(result, "images"), { recursive: true });
  await mkdir(join(result, "sparse-upright"));
  await writeFile(join(result, "images/0000.jpg"), "prepared-photo");
  await writeFile(join(result, "sparse-upright/cameras.bin"), "estimated-cameras");
  await writeFile(join(result, "room.room.json"), "point-scene");
  await writeFile(join(result, "sources.json"), "[]");
  await writeFile(join(result, "report.json"), JSON.stringify({
    summary: { usedPhotos: 8, totalPhotos: 8, verdict: "partial", advice: [] },
    photos: manifest().files.map((f, i) => ({ photo: String(i).padStart(4, "0") + ".jpg", used: true })),
    splat: { status: "ready", detail: "old checkpoint" },
  }));
  await writeFile(join(root, id, "worker.json"), JSON.stringify({ status: "ready" }));
  expect((await request([id, "refine"], "POST", { quality: "balanced" }, OTHER)).status).toBe(404);
  const response = await request([id, "refine"], "POST", { quality: "balanced" });
  expect(response.status).toBe(201);
  const refined = await response.json();
  expect(refined.id).not.toBe(id);
  expect(refined.uploaded).toBe(0);
  expect(refined.report.splat).toBeUndefined();
  expect(await readFile(join(root, refined.id, "result/sparse-upright/cameras.bin"), "utf8")).toBe("estimated-cameras");
  expect(await readFile(join(result, "images/0000.jpg"), "utf8")).toBe("prepared-photo");
  expect(mocks.spawn).toHaveBeenCalledTimes(1);
});

it("uses measured points when splat training failed, even if a partial file exists", async () => {
  const id = await create(); const result = join(root, id, "result");
  await mkdir(result);
  await writeFile(join(root, id, "worker.json"), JSON.stringify({ status: "ready" }));
  await writeFile(join(result, "room.spz"), "partial");
  await writeFile(join(result, "room.room.json"), "valid-points");
  await writeFile(join(result, "report.json"), JSON.stringify({ splat: { status: "failed" } }));
  const response = await request([id, "files", "scene"]);
  expect(response.headers.get("content-disposition")).toContain("room.room.json");
  expect(await response.text()).toBe("valid-points");
});

it("estimates build time and warns when the 45 minute limit is likely", () => {
  expect(estimate(30, "preview")).toBe("usually 10 to 20 minutes");
  expect(estimate(100, "detail")).toMatch(/full 45 minutes/);
  expect(estimate(1, "balanced")).toBe("usually under a minute");
});
