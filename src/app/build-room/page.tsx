"use client";
import "./build-room.css";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { buildRequest, estimate, type LocalBuild } from "@/lib/local-build";

const KEY = "afterimage:local-build";
function remember(id: string) { try { localStorage.setItem(KEY, id); } catch { /* Resume is optional. */ } }
function remembered() { try { return localStorage.getItem(KEY); } catch { return null; } }
const active = (job: LocalBuild | null) => !!job && ["starting", "running"].includes(job.status);
const stageNames: Record<string, string> = {
  preparing: "Preparing photos", "finding details": "Finding shared details",
  "comparing photos": "Matching overlapping views", "working out camera positions": "Solving photo positions",
  "turning the room upright": "Leveling the room", "preparing splats": "Preparing the room surface",
  "training splats": "Refining the room", "estimating depth": "Estimating depth from the photo", ready: "Room built", failed: "Build stopped",
};
export default function BuildRoom() {
  const [available, setAvailable] = useState<boolean | null>(null), [reason, setReason] = useState("");
  const [files, setFiles] = useState<File[]>([]), [quality, setQuality] = useState("balanced");
  const [job, setJob] = useState<LocalBuild | null>(null), [recent, setRecent] = useState<LocalBuild[]>([]);
  const [uploading, setUploading] = useState(false), [sent, setSent] = useState(0), [problem, setProblem] = useState("");
  const [refining, setRefining] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const refresh = useCallback(async () => {
    const data = await (await buildRequest("")).json();
    setAvailable(data.available); setReason(data.reason ?? "");
    if (data.jobs) setRecent(data.jobs);
    return data as { available: boolean; jobs?: LocalBuild[] };
  }, []);
  useEffect(() => {
    let live = true;
    void buildRequest("").then((r) => r.json()).then((data) => {
      if (!live) return;
      setAvailable(data.available); setReason(data.reason ?? ""); setRecent(data.jobs ?? []);
      const found = data.jobs?.find((j: LocalBuild) => j.id === remembered());
      if (found) { setJob(found); setQuality(found.quality); }
    }).catch((error) => { if (live) { setAvailable(false); setReason(error.message); } });
    return () => { live = false; };
  }, []);
  const jobId = job?.id, jobState = job?.status;
  useEffect(() => {
    if (!jobId || !jobState || !["uploading", "starting", "running"].includes(jobState)) return;
    let live = true;
    const timer = setInterval(() => {
      void buildRequest("/" + jobId).then((r) => r.json()).then((next) => {
        if (live) { setJob(next); if (["ready", "failed", "cancelled"].includes(next.status)) void refresh(); }
      }).catch((error) => { if (live) setProblem(error.message); });
    }, 2000);
    return () => { live = false; clearInterval(timer); };
  }, [jobId, jobState, refresh]);

  async function build() {
    setProblem("");
    const sum = files.reduce((n, f) => n + f.size, 0);
    if (files.length < 1 || files.length > 100 || files.some((f) => !/\.(jpe?g|png|heic|heif)$/i.test(f.name) || f.size > 32 * 1024 * 1024) || sum > 512 * 1024 * 1024) {
      setProblem("Choose 1 to 100 JPG, PNG or HEIC photos, each under 32 MB and up to 512 MB total."); return;
    }
    const stop = new AbortController(); controller.current = stop;
    setUploading(true); setSent(0);
    try {
      let id = job?.status === "uploading" ? job.id : undefined;
      if (id && job && !job.files.every((f, i) => f.name === files[i]?.name && f.size === files[i]?.size))
        throw new Error("Choose the same photos to resume this upload, or cancel it and start a new build.");
      if (!id) {
        const created = await (await buildRequest("", { method: "POST", signal: stop.signal,
          headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quality, files: files.map((f) => ({ name: f.name, size: f.size })) }) })).json();
        id = created.id as string; remember(id);
      }
      setJob(await (await buildRequest("/" + id)).json());
      for (let i = 0; i < files.length; i++) {
        await buildRequest(`/${id}/photos/${i}`, { method: "PUT", body: files[i], signal: stop.signal });
        setSent(i + 1);
      }
      const started = await (await buildRequest(`/${id}/start`, { method: "POST", signal: stop.signal })).json();
      setJob(started); setFiles([]); void refresh();
    } catch (error) { if (!stop.signal.aborted) setProblem((error as Error).message); }
    finally { setUploading(false); controller.current = null; }
  }
  async function cancel() {
    controller.current?.abort();
    if (!job) return;
    try { setJob(await (await buildRequest(`/${job.id}/cancel`, { method: "POST" })).json()); void refresh(); }
    catch (error) { setProblem((error as Error).message); }
  }
  async function refine() {
    if (!job || refining) return;
    setProblem(""); setRefining(true);
    try {
      const next = await (await buildRequest(`/${job.id}/refine`, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quality: quality === "detail" ? "detail" : "balanced" }) })).json();
      setJob(next); setQuality(next.quality); remember(next.id); void refresh();
    } catch (error) { setProblem((error as Error).message); }
    finally { setRefining(false); }
  }
  async function remove(id: string) {
    try {
      await buildRequest("/" + id, { method: "DELETE" });
      if (job?.id === id) { setJob(null); try { localStorage.removeItem(KEY); } catch { /* No stored resume key. */ } }
      await refresh();
    } catch (error) { setProblem((error as Error).message); }
  }
  const progress = job?.progress;
  const busy = uploading || refining || active(job);
  const single = job?.report?.summary.verdict === "single photo";
  return (
    <main className="build-room">
      <header><strong>Afterimage</strong><Link href="/">Back to the room</Link></header>
      <h1>Build a room you can walk through</h1>
      <p className="lead">Have just one photo? <Link href="/?add=photo">Turn it into a room</Link> in any browser, in seconds.</p>
      <p>This page is for many photos of the same room, 8 to 100, taken from different spots. Afterimage works out where each was taken and builds a room you can move around in. It runs on this computer with no paid service, and takes 10 to 30 minutes.</p>
      {available === null && <p role="status">Checking the local builder…</p>}
      {available === false && <p role="status">{reason}</p>}
      {available && <section aria-labelledby="choose-photos">
        <h2 id="choose-photos">Photos of one room</h2>
        <p>One photo is enough: an old family picture becomes a room you can look around, with dark gaps where the camera never saw. For a room you can walk through, choose 8 to 100 overlapping photos from the same day (20 to 40 work best); move sideways between shots and keep furniture and lighting unchanged.</p>
        <label className="upload">Choose room photos<input type="file" multiple accept=".jpg,.jpeg,.png,.heic,.heif" disabled={busy}
          onChange={(e) => { setFiles(Array.from(e.target.files ?? [])); e.target.value = ""; setProblem(""); }} /></label>
        {files.length > 0 && <p>{files.length} {files.length === 1 ? "photo" : "photos"} selected · {(files.reduce((n, f) => n + f.size, 0) / 1024 / 1024).toFixed(1)} MB · {estimate(files.length, quality)}</p>}
        {(files.length === 0 || files.length >= 8) && <label className="build-preset">Room quality<select aria-label="Room quality" value={quality} disabled={busy || job?.status === "uploading"} onChange={(e) => setQuality(e.target.value)}>
          <option value="preview">Quick preview</option><option value="balanced">Balanced</option><option value="detail">More detail</option>
        </select></label>}
        {files.length > 0 && files.length < 8 ? <p className="hint">{files.length === 1 ? "This photo" : `The sharpest of these ${files.length} photos`} becomes a room in 3D from its estimated depth. The first build downloads a free 99 MB depth model once.</p> : <p className="hint">{quality === "preview" ? "A rough room with up to 6 minutes of surface training. Matching the photos still takes most of the time; use Improve room quality afterwards for detail without matching again." : quality === "detail" ? "Up to 20 minutes of surface training; best for a carefully captured set." : "Denser room surfaces, with up to 15 minutes of training."} Finding photo positions takes additional time. You can keep this page open or return later in this browser.</p>}
        <button className="primary" disabled={busy || files.length < 1} onClick={() => void build()}>{uploading ? "Uploading to this computer…" : job?.status === "uploading" ? "Resume upload and build" : "Build room"}</button>
      </section>}
      {problem && <p role="alert">{problem}</p>}
      {job && <section aria-labelledby="build-progress">
        <h2 id="build-progress">{job.status === "ready" ? "Your room is ready to preview" : job.status === "failed" ? "These photos could not make a room" : job.status === "cancelled" ? "Build cancelled" : "Building your room"}</h2>
        <p role="status">{uploading ? `Uploading photo ${Math.min(sent + 1, files.length)} of ${files.length}`
          : job.status === "uploading" ? "Upload paused. Choose the same photos to resume, or cancel this build."
          : active(job) ? stageNames[progress?.stage ?? ""] ?? "Starting the local builder…"
          : job.status === "cancelled" ? "Processing has stopped. Your original photos are unchanged."
          : job.status === "failed" ? job.message ?? "The local builder stopped before it could create a scene."
          : job.message ?? (job.hasSplats ? "The room is built. Check its coverage before keeping it." : "Only measured points are available; surface training did not finish.")}</p>
        {busy && <progress aria-label="Current build stage" {...(uploading ? { max: files.length, value: sent } : progress?.photosTotal ? { max: progress.photosTotal, value: progress.photosDone ?? 0 } : progress?.pairsTotal ? { max: progress.pairsTotal, value: progress.pairsDone ?? 0 } : {})} />}
        {active(job) && progress?.photosTotal && <p>{progress.photosDone} of {progress.photosTotal} photos checked</p>}
        {active(job) && progress?.pairsTotal && <p>{progress.pairsDone} of {progress.pairsTotal} view pairs compared</p>}
        {active(job) && progress?.totalSteps && <p>Last saved checkpoint: {progress.steps} of {progress.totalSteps} training steps</p>}
        {(uploading || active(job) || job.status === "uploading") && <button type="button" className="quiet" onClick={() => void cancel()}>Cancel build</button>}
        {job.report && <div role="region" aria-label="Build coverage">
          <h3>{single ? "Built from one photo" : `${job.report.summary.usedPhotos} of ${job.report.summary.totalPhotos} photos placed`}</h3>
          <p>{single ? "Only what the camera saw is there." : `Coverage: ${job.report.summary.verdict}.`} Missing views are not invented.</p>
          {job.report.splat && <p>{job.report.splat.detail}</p>}
          {job.report.summary.advice.length > 0 && <ul>{job.report.summary.advice.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          {job.report.photos.some((p) => !p.used) && <details><summary>Photos not placed</summary><ul>{job.report.photos.filter((p) => !p.used).map((p, i) => <li key={i}>{p.photo}: {p.reason}</li>)}</ul></details>}
        </div>}
        {job.status === "ready" && <div className="build-actions">
          <Link className="button primary" href={`/?build=${job.id}`}>Open room</Link>
          {!single && <><button disabled={refining} onClick={() => void refine()}>{refining ? "Starting refinement…" : "Improve room quality"}</button>
          <p className="hint">Refining reuses these photos and their measured positions. No second upload or matching pass is needed. The existing build is kept.</p></>}
        </div>}
      </section>}
      {recent.length > 0 && <section><h2>Local builds</h2><ul className="local-builds">{recent.map((item) => <li key={item.id}>
        <button className="quiet" onClick={() => { setJob(item); setQuality(item.quality); remember(item.id); setProblem(""); }}>{item.photoCount} photos · {item.status}</button>
        {!["starting", "running"].includes(item.status) && <button className="quiet" onClick={() => void remove(item.id)}>Remove local build</button>}
      </li>)}</ul><p className="hint">Removing a local build deletes its uploaded copies and generated files. Your original photos are unchanged.</p></section>}
    </main>
  );
}
