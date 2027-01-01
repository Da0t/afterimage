"use client";
import "../build-room.css";
import Link from "next/link";
import { useRef, useState } from "react";
import { reconstructionCommand, reconstructionReport, type ReconstructionReport } from "@/lib/reconstruction";

const SETUP = "python3 -m venv .venv-reconstruction\n.venv-reconstruction/bin/pip install -r scripts/reconstruction-requirements.txt";

export default function BuildRoom() {
  const [photos, setPhotos] = useState(""), [output, setOutput] = useState("");
  const [detail, setDetail] = useState(false), [copied, setCopied] = useState("");
  const [report, setReport] = useState<ReconstructionReport | null>(null);
  const [problem, setProblem] = useState("");
  const reportRead = useRef(0);
  let command = "", pathProblem = "";
  if (photos && output) {
    try { command = reconstructionCommand(photos, output, detail); }
    catch (error) { pathProblem = (error as Error).message; }
  }
  async function copy(value: string, label: string) {
    try { await navigator.clipboard.writeText(value); setCopied(label); }
    catch { setCopied("Copy was unavailable. Select the command and copy it manually."); }
  }
  return (
    <main className="build-room">
      <header><strong>Afterimage</strong><Link href="/">Back to the room</Link></header>
      <h1>Build a room from photos</h1>
      <p className="lead">Use overlapping photos of one place, then bring the measured scene into your room.</p>
      <p>This runs on your computer, outside the browser. Photos and folder paths stay on this device. No paid service or model key is needed.</p>

      <section aria-labelledby="prepare-photos">
        <h2 id="prepare-photos">1. Choose one room</h2>
        <p>Use 20 to 40 overlapping photos taken on the same day. The tool accepts 8 to 100. Keep the lights and furniture unchanged, and put different years in separate folders.</p>
        <p>The result can have gaps, blurry surfaces or missing photos. It cannot recover a part of the room that was never photographed.</p>
      </section>
      <section aria-labelledby="build-locally">
        <h2 id="build-locally">2. Run the local builder</h2>
        <p>On Mac or Linux, open Terminal in your Afterimage project folder. Run this setup once. The first build downloads free tools and models.</p>
        <pre><code>{SETUP}</code></pre>
        <button type="button" onClick={() => void copy(SETUP, "Setup copied.")}>Copy setup</button>
        <div className="build-paths">
          <label>Photo folder<input maxLength={4096} value={photos} onChange={(e) => { setPhotos(e.target.value); setCopied(""); }} placeholder="/Users/you/Pictures/one-room" autoComplete="off" spellCheck={false} /></label>
          <label>New output folder<input maxLength={4096} value={output} onChange={(e) => { setOutput(e.target.value); setCopied(""); }} placeholder="/Users/you/Desktop/my-room-scene" autoComplete="off" spellCheck={false} /></label>
          <p className="hint">Use full paths without surrounding quotes. On Mac, select a folder in Finder and press Option + Command + C to copy its path. The output folder must not exist yet and must be outside the project.</p>
          <label className="build-quality"><input type="checkbox" checked={detail} onChange={(e) => { setDetail(e.target.checked); setCopied(""); }} />Train for more detail</label>
          <p className="hint">{detail ? "Up to 15 minutes of splat training after matching photos. A slower computer may stop before the target is reached." : "A quick 1,000-step preview with a six-minute training limit. Matching photos takes additional time. Expect a rough result."}</p>
        </div>
        {pathProblem && <p role="alert">{pathProblem}</p>}
        {command && <pre role="region" aria-label="Build command"><code>{command}</code></pre>}
        <button type="button" disabled={!command} onClick={() => void copy(command, "Build command copied.")}>Copy build command</button>
        <p role="status" className="hint">{copied}</p>
        <p>Paste the build command into Terminal. It does not run when you copy it. Watch the photo counts and stages; the report explains photos that could not be placed.</p>
      </section>
      <section aria-labelledby="check-result">
        <h2 id="check-result">3. Check what was built</h2>
        <p>Open the generated report.json here to see the outcome. The file is read locally and is not saved or uploaded.</p>
        <label className="upload">Choose reconstruction report<input type="file" accept=".json,application/json" onChange={async (event) => {
          const file = event.target.files?.[0]; event.target.value = "";
          if (!file) return;
          const ticket = ++reportRead.current;
          setProblem(""); setReport(null);
          try {
            if (file.size > 500_000) throw new Error("Report too large");
            const parsed = reconstructionReport.parse(JSON.parse(await file.text()));
            if (ticket === reportRead.current) setReport(parsed);
          } catch {
            if (ticket === reportRead.current)
              setProblem("Choose the report.json written by the local builder, under 500 KB.");
          }
        }} /></label>
        {problem && <p role="alert">{problem}</p>}
        {report && <div className="build-report" role="region" aria-label="Reconstruction result">
          <h3>{report.summary.usedPhotos} of {report.summary.totalPhotos} photos placed</h3>
          <p>Coverage: {report.summary.verdict}.{report.summary.directionsPhotographedPercent !== undefined && ` Camera directions: ${report.summary.directionsPhotographedPercent}%. This is not a percentage of room surfaces recovered.`}</p>
          <p>{report.summary.usedPhotos === 0
            ? "No scene was reconstructed. Choose a set with more overlapping detail and try again."
            : report.splat
              ? `Splat training: ${report.splat.status}. ${report.splat.detail}`
              : "No trained splat is recorded. Look for room.room.json to preview the measured points."}</p>
          {report.summary.advice.length > 0 && <><h3>What would help</h3><ul>{report.summary.advice.map((advice, i) => <li key={i}>{advice}</li>)}</ul></>}
          {report.photos.some((photo) => !photo.used) && <details><summary>Photos not placed</summary><ul>{report.photos.filter((photo) => !photo.used).map((photo, i) => <li key={i}><strong>{photo.photo}</strong>: {photo.reason ?? "Its position could not be established."}</li>)}</ul></details>}
        </div>}
      </section>
      <section aria-labelledby="open-result">
        <h2 id="open-result">4. Bring it into Afterimage</h2>
        <p>Return to your room and choose <strong>Open a scene</strong>. Select <strong>room.spz and view.json together</strong>. If splat training failed, open <strong>room.room.json</strong> for the sparse measured points. Open one scene at a time.</p>
        <p>Previewing stays on this device. To keep the scene and add memories, sign in, save it in your room with its approximate date, then attach a memory to a view. Keeping it is a separate private upload.</p>
        <Link href="/">Return to the room</Link>
      </section>
    </main>
  );
}
