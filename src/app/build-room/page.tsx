"use client";
import "./build-room.css";
import Link from "next/link";
import { FileRow } from "@/components/file-button";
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
  const waitingUpload = job?.status === "uploading";
  return (
    <main className="build-room">
      <header><strong>Afterimage</strong><Link href="/">Back to the room</Link></header>
      <div className="build-columns">
        <div className="build-guide">
          <h1>Build a room you can walk through</h1>
          <p>This takes many photos of one room and 10 to 30 minutes on this computer. The photos stay on it.</p>
          <h2>Photos that work</h2>
          <ul>
            <li>20 to 40 is best. 8 is the fewest, 100 the most.</li>
            <li>All from the same day, with the lights and furniture left alone.</li>
            <li>A step sideways between shots, so each overlaps the last.</li>
          </ul>
          <p>Only have one photo? <Link href="/?add=photo">Turn it into a room</Link> in your browser.</p>
        </div>
        <div className="build-work">
      {available === null && <p role="status" className="hint">Checking the local builder…</p>}
      {available === false && <section><h2>Not available here</h2><p role="status">{reason}</p><div className="actions"><Link className="button primary" href="/?add=photo">Turn one photo into a room</Link></div></section>}
      {problem && <p role="alert" className="problem">{problem}</p>}
      {job && <section aria-labelledby="build-progress">
        <h2 id="build-progress">{job.status === "ready" ? "Your room is ready" : job.status === "failed" ? "These photos could not make a room" : job.status === "cancelled" ? "Build cancelled" : "Building your room"}</h2>
        <p role="status">{uploading ? `Copying photo ${Math.min(sent + 1, files.length)} of ${files.length}`
          : waitingUpload ? "The upload stopped. Choose the same photos to go on, or cancel this build."
          : active(job) ? stageNames[progress?.stage ?? ""] ?? "Starting…"
          : job.status === "cancelled" ? "Your original photos are unchanged."
          : job.status === "failed" ? job.message ?? "The builder stopped before it could make a room."
          : job.message ?? (job.hasSplats ? "Look around it before you keep it." : "Only measured points are available, because the surfaces were not finished.")}</p>
        {busy && <progress aria-label="Current build stage" {...(uploading ? { max: files.length, value: sent } : progress?.photosTotal ? { max: progress.photosTotal, value: progress.photosDone ?? 0 } : progress?.pairsTotal ? { max: progress.pairsTotal, value: progress.pairsDone ?? 0 } : {})} />}
        {active(job) && progress?.photosTotal && <p className="hint">{progress.photosDone} of {progress.photosTotal} photos checked</p>}
        {active(job) && progress?.pairsTotal && <p className="hint">{progress.pairsDone} of {progress.pairsTotal} pairs of photos compared</p>}
        {active(job) && progress?.totalSteps && <p className="hint">{progress.steps} of {progress.totalSteps} steps saved</p>}
        {active(job) && <p className="hint">You can leave this page and come back to it in this browser.</p>}
        {(uploading || active(job) || waitingUpload) && <div className="actions"><button type="button" onClick={() => void cancel()}>Cancel build</button></div>}
        {job.report && <div className="build-report" role="region" aria-label="Build coverage">
          <h3>{single ? "Built from one photo" : `${job.report.summary.usedPhotos} of ${job.report.summary.totalPhotos} photos placed`}</h3>
          <p>{single ? "Only what the camera saw is there." : `Coverage: ${job.report.summary.verdict}.`} What no photo shows stays empty.</p>
          {job.report.splat && <p>{job.report.splat.detail}</p>}
          {job.report.summary.advice.length > 0 && <ul>{job.report.summary.advice.map((a, i) => <li key={i}>{a}</li>)}</ul>}
          {job.report.photos.some((p) => !p.used) && <details><summary>Photos not placed</summary><ul>{job.report.photos.filter((p) => !p.used).map((p, i) => <li key={i}>{p.photo}: {p.reason}</li>)}</ul></details>}
        </div>}
        {job.status === "ready" && <>
          <div className="actions">
            <Link className="button primary" href={`/?build=${job.id}`}>Open room</Link>
            {!single && <button disabled={refining} onClick={() => void refine()}>{refining ? "Starting…" : "Improve room quality"}</button>}
          </div>
          {!single && <p className="hint">Improving uses the same photos and keeps this room as it is.</p>}
        </>}
      </section>}
      {available && <section aria-labelledby="choose-photos">
        <h2 id="choose-photos">{job && !waitingUpload ? "Build another room" : "Your photos"}</h2>
        <FileRow label="Choose room photos" className={files.length ? "" : "primary"} accept=".jpg,.jpeg,.png,.heic,.heif" multiple disabled={busy}
          title={files.length > 0 ? `${files.length} ${files.length === 1 ? "photo" : "photos"}, ${(files.reduce((n, f) => n + f.size, 0) / 1024 / 1024).toFixed(1)} MB` : "Nothing chosen yet"} note="JPG, PNG or HEIC"
          onChoose={(chosen) => { setFiles(chosen); setProblem(""); }}>{files.length ? "Change" : "Choose"}</FileRow>
        {(files.length === 0 || files.length >= 8) && <label>Room quality<select aria-label="Room quality" value={quality} disabled={busy || waitingUpload} onChange={(e) => setQuality(e.target.value)}>
          <option value="preview">Quick preview</option><option value="balanced">Balanced</option><option value="detail">More detail</option>
        </select></label>}
        <p className="hint">{files.length > 0 && files.length < 8
          ? `${files.length === 1 ? "This photo" : `The sharpest of these ${files.length} photos`} becomes a room from its estimated depth, ${estimate(files.length, quality)}. The first build downloads a free 99 MB model once.`
          : <>{quality === "preview" ? "A rough room. You can improve it afterwards without starting over." : quality === "detail" ? "Best for a carefully taken set." : "Good detail for most rooms."}{files.length > 0 && ` With ${files.length} photos: ${estimate(files.length, quality)}.`}</>}</p>
        <div className="actions"><button className="primary" disabled={busy || files.length < 1} onClick={() => void build()}>{uploading ? "Copying photos…" : waitingUpload ? "Resume upload and build" : "Build room"}</button></div>
      </section>}
      {recent.length > 0 && <section><h2>Rooms built on this computer</h2><ul className="local-builds">{recent.map((item) => <li key={item.id}>
        <button className="quiet" onClick={() => { setJob(item); setQuality(item.quality); remember(item.id); setProblem(""); }}>{item.photoCount} {item.photoCount === 1 ? "photo" : "photos"}, {item.status}</button>
        {!["starting", "running"].includes(item.status) && <button className="quiet" aria-label="Remove local build" onClick={() => void remove(item.id)}>Remove</button>}
      </li>)}</ul><p className="hint">Removing one deletes its files here. Your original photos are unchanged.</p></section>}
        </div>
      </div>
    </main>
  );
}
