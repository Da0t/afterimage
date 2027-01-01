import "server-only";
import { randomBytes } from "node:crypto";
import { access } from "node:fs/promises";
import { createReadStream } from "node:fs";
import { Readable } from "node:stream";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { BuildError, createJob, manifestSchema, recentJobs, jobStatus, uploadPhoto, startJob, cancelJob, removeJob, resultFile, refineJob } from "./jobs";

const COOKIE = "afterimage-local-builder";
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
function enabled(request: Request) {
  return process.platform !== "win32" && process.env.NODE_ENV === "development" && process.env.AFTERIMAGE_LOCAL_RECONSTRUCTION === "true" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);
}
function originAllowed(request: Request) {
  const origin = request.headers.get("origin");
  return request.headers.get("sec-fetch-site") !== "cross-site" &&
    (origin === new URL(request.url).origin || (request.method === "GET" && !origin));
}
async function smallJson(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new BuildError("Build details are missing.");
  let text = "", size = 0;
  const decoder = new TextDecoder();
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 64_000) { await reader.cancel(); throw new BuildError("Build details are too large.", 413); }
    text += decoder.decode(value, { stream: true });
  }
  try { return JSON.parse(text + decoder.decode()); } catch { throw new BuildError("Build details could not be read."); }
}
export async function handleLocalBuild(request: NextRequest, parts: string[]) {
  try {
    if (!enabled(request)) {
      if (!parts.length && request.method === "GET") return NextResponse.json({ available: false,
        reason: "Building from many photos needs the Afterimage app running on your own computer, so it is not available here. One photo works right here: use Turn it into a room above." }, { headers });
      throw new BuildError("Local room building is unavailable in this copy.", 404);
    }
    if (!originAllowed(request)) throw new BuildError("Open the builder from the Afterimage app on this computer.", 403);
    let owner = request.cookies.get(COOKIE)?.value;
    if (!parts.length && request.method === "GET") {
      const python = join(process.cwd(), ".venv-reconstruction", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      if (!await access(python).then(() => true, () => false))
        return NextResponse.json({ available: false, reason: "The local reconstruction tools are not installed in this copy yet." }, { headers });
      if (!owner || !/^[a-f0-9]{64}$/.test(owner)) owner = randomBytes(32).toString("hex");
      const response = NextResponse.json({ available: true, jobs: await recentJobs(owner) }, { headers });
      response.cookies.set(COOKIE, owner, { httpOnly: true, sameSite: "strict", secure: new URL(request.url).protocol === "https:", path: "/api/local-build", maxAge: 7 * 86400 });
      return response;
    }
    if (!owner || !/^[a-f0-9]{64}$/.test(owner)) throw new BuildError("Open the build page first.", 401);
    if (!parts.length && request.method === "POST") {
      const parsed = manifestSchema.safeParse(await smallJson(request));
      if (!parsed.success) throw new BuildError("Choose 1 to 100 JPG, PNG or HEIC photos, each under 32 MB and up to 512 MB in total.");
      return NextResponse.json(await createJob(owner, parsed.data), { status: 201, headers });
    }
    const [id, action, index] = parts;
    if (parts.length === 2 && action === "refine" && request.method === "POST") {
      const body = await smallJson(request) as { quality?: string };
      if (!body || !["balanced", "detail"].includes(body.quality ?? "")) throw new BuildError("Choose balanced or detail quality.");
      return NextResponse.json(await refineJob(owner, id, body.quality as "balanced" | "detail"), { status: 201, headers });
    }
    if (parts.length === 1 && request.method === "GET") return NextResponse.json(await jobStatus(owner, id), { headers });
    if (parts.length === 1 && request.method === "DELETE") { await removeJob(owner, id); return new Response(null, { status: 204, headers }); }
    if (parts.length === 3 && action === "photos" && request.method === "PUT") {
      if (!/^\d{1,3}$/.test(index)) throw new BuildError("Photo not found.", 404);
      await uploadPhoto(owner, id, Number(index), request.body);
      return new Response(null, { status: 204, headers });
    }
    if (parts.length === 2 && request.method === "POST" && ["start", "cancel"].includes(action)) {
      if (action === "start") await startJob(owner, id); else await cancelJob(owner, id);
      return NextResponse.json(await jobStatus(owner, id), { headers });
    }
    if (parts.length === 3 && action === "files" && request.method === "GET") {
      const file = await resultFile(owner, id, index);
      return new Response(Readable.toWeb(createReadStream(file.path)) as ReadableStream, { headers: { ...headers,
        "Content-Type": file.name.endsWith(".json") ? "application/json" : "application/octet-stream",
        "Content-Length": String(file.size), "Content-Disposition": `attachment; filename="${file.name}"` } });
    }
    throw new BuildError("Build action not found.", 404);
  } catch (error) {
    return NextResponse.json({ error: error instanceof BuildError ? error.message : "The local build request could not finish. Try again." },
      { status: error instanceof BuildError ? error.status : 500, headers });
  }
}
