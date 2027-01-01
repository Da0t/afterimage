# In-app local room builder

For one photo, nothing here is needed: the room page builds it in the browser on any device (`src/lib/photo-room.ts`). This page is for many photos. On the configured Mac, open `/build-room`, choose 1–100 photos and press **Build room**. With 1–7 photos, `scripts/photo_to_room.py` turns the sharpest photo into splats at depth estimated by Depth Anything V2 Small (Apache-2.0, ONNX on CPU, about 6 seconds plus a one-time 99 MB download). Pixels on object edges are dropped rather than stretched, so unseen space stays dark; a one-photo room cannot be refined. With 8–100 overlapping photos the COLMAP/Brush pipeline below runs. There is no Terminal step in the build flow. Photos upload to the Next.js process on this computer, then the existing Python/COLMAP/Brush pipeline runs locally. Progress survives leaving the page, and **Open room** fetches the output directly into Afterimage's normal viewer and save controls.

**Improve room quality** creates a separate refinement build from the original estimated cameras and prepared photos. It does not upload the photos again, use supplied ground-truth calibration, or overwrite the original result. Missing views are still missing; denser splats cannot recover unseen geometry.

## Availability and cost

- Enabled on this development machine through ignored `AFTERIMAGE_LOCAL_RECONSTRUCTION=true` and the installed `.venv-reconstruction` environment.
- Production/hosted execution is disabled even if the flag is accidentally set. There is no paid-cloud fallback.
- The dev server binds to loopback. Requests require the local app origin and a browser-owned HttpOnly capability cookie. WorkOS still controls saving to private Convex rooms; the local builder does not grant room membership.
- The worker receives a small allowlist of local runtime environment variables, not the provider keys from `.env.local`.
- A newly installed checkout still needs the free local Python dependencies once. Existing [manual setup](../scripts/README.md) remains available for developers; normal building and refinement use the app.

## Limits and lifecycle

Each photo is limited to 32 MB; each set to 512 MB. Uploads stream one at a time to a private directory outside Git, under `~/.cache/afterimage/builds`. Input names never become shell commands or arbitrary output paths. Only supported photo extensions and UUID job IDs are accepted. No job logs or arbitrary files are served through the API.

Only one compute job runs at a time on the computer. Uploads can be retried with the same selected files. Cancellation writes a control marker; the supervisor terminates that build's child process group, including Brush. A build has a 45-minute overall ceiling, and each quality preset has a smaller training limit. Completed checkpoints are preserved at training time limits; the report distinguishes partial training, failed splats and a sparse-point fallback.

Uploaded copies and generated files stay locally until **Remove local build** is used. Original files selected from the user's photo folder are untouched. There are per-browser and total retained-job limits plus a free-disk check. Local build ownership is browser-specific; share a kept scene through the app's existing private-room controls instead of sending a local job URL.

## Quality presets

| Preset | Target steps | Long image edge | Training limit |
| --- | --- | --- | --- |
| Quick preview | 1,000 | 800 px | 6 minutes |
| Balanced | 7,000 | 1,000 px | 15 minutes |
| More detail | 12,000 | 1,200 px | 20 minutes |

Matching/solving takes additional time. Brush now refines every 100 iterations with a 0.2 growth fraction and a 200,000-splat ceiling, instead of the previous slower growth from a small sparse seed. The intent is denser, sharper room surfaces within bounded local GPU memory. Actual visual comparisons are recorded in RECONSTRUCTION-VALIDATION.md; a parameter change alone is not proof of quality.

## Implementation and evidence

`src/server/local-build` handles local ownership, bounded streaming, lifecycle and whitelisted artifacts. `/api/local-build` stays outside WorkOS Proxy's body buffering; Next.js otherwise truncates proxied request bodies over its default 10 MB. Local origin/ownership checks are performed in the route itself. The fixed detached worker supervises the existing pipeline and records state on disk, so a page reload does not abandon GPU work.

Targeted tests cover production/origin refusal, ownership, malformed paths, oversized/incomplete uploads, one-job concurrency, idempotent start, provider-key exclusion, cancellation, artifact recovery, refinement and sparse fallback. UI checks cover uploads/progress, reload/cancel and unavailable-hosted behavior. An opt-in real-photo Playwright test uploads a permitted set through the actual UI, waits for real reconstruction, opens the result and tests camera motion.

```sh
AFTERIMAGE_TEST_PHOTOS="/absolute/photo/folder" pnpm exec playwright test --config=playwright.local.config.ts
```

That is a developer acceptance command, not a user-facing build requirement. `AFTERIMAGE_VISIBLE_DEMO=1` runs the same acceptance path in a headed window and records a silent video on the Desktop.
