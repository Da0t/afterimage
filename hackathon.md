# Hackathon log

- **Project:** Afterimage
- **Event:** Build Break
- **What it does:** Turns one old photo, or a set of overlapping ones, into a 3D room on your own computer, then lets a family leave memories on the exact spot where they happened.
- **Live app:** https://afterimage-memories.vercel.app
- **Repo:** https://github.com/Da0t/afterimage
- **Frontend:** Vercel
- **Convex deployment:** https://graceful-leopard-581.convex.cloud
- **Components:** none
- **Partner stack:** convex, workos, photon, composio, mastra, assemblyai, supermemory, sentry
- **Convex features:** schema, indexes, queries, mutations, actions, HTTP actions, scheduling, file storage, auth identity, membership checks
- **Auth:** WorkOS
- **AI models:** assemblyai-stt-3-7, depth-anything-v2-small
- **Started:** 2026-12-29T23:05:33Z
- **Last updated:** 2027-01-01T08:54:26Z

## Partner evidence

- **Convex:** memories, rooms, invitations, private scene files and background jobs, the live app's backend (`convex/schema.ts`, `convex/memories.ts`, `convex/lib/access.ts`, `convex/http.ts`)
- **WorkOS:** sign-in for private rooms, live on the deployed app (`src/proxy.ts`, `src/app/auth/callback/route.ts`, `convex/auth.config.ts`, `convex.json`)
- **Photon:** iMessage texts become suggested memories after one-use pairing and review; receiver live: a live-app webhook was created and Photon's test ping was signature-verified by the production backend; no real message sent yet (`convex/photon.ts`, `convex/lib/photonWebhook.ts`, `convex/http.ts`)
- **Composio:** user-scoped OAuth link and read-only discovery of connected photo sources; configured on the live app, Google Drive not yet linked (`convex/cloudProvider.ts`, `src/server/integrations/cloud-connections.ts`); `scripts/composio-connect.mjs` is build tooling
- **Mastra:** workflow that reviews a photo set before building (`src/mastra/workflows/capture-review.ts`)
- **AssemblyAI:** transcribes recorded voice memories after approval; configured on the live app, key checked, no live transcription yet (`convex/voiceProvider.ts`, `convex/voice.ts`)
- **Supermemory:** opt-in search across a room's memories and scenes; configured on the live app, key checked with the app's own search call (`convex/searchProvider.ts`, `convex/search.ts`)
- **Sentry:** viewer and capture failure reports; configured on the live app, the report route accepts reports, arrival in Sentry not yet checked (`src/server/integrations/monitoring.ts`)

## Log

### 2027-01-02 - 5b6a5ce

Every sponsor is now configured on the live app on the same free accounts; a new Photon webhook for the live backend passed a signature-checked ping, and the AssemblyAI and Supermemory keys answered read-only calls. New: read-only room links stored as hashes in Convex (`convex/shares.ts`, `/view`), phone tilt to look around one-photo rooms, automatic border trim and fade repair for scanned prints (tested on a public-domain 1958 print), and in-browser voice recording for AssemblyAI. Verified on the live site: print cleanup, tilt and refusal of a wrong link. Not yet verified live: a real link made by a signed-in owner, a recorded voice memory, a real iMessage.

### 2026-12-29 - ae4d37b

Started the Next.js app with a local 3D room viewer, after the project brief and roadmap (`9de1dc2`).

### 2026-12-29 - 6c80137

Connected Convex and WorkOS for development, and added the Mastra photo-set review workflow (`convex/auth.config.ts`, `src/mastra/workflows/capture-review.ts`).

### 2026-12-30 - 3b3436a

Signed-in people can save private memories that remember where the camera was looking (schema, queries, mutations, identity; `convex/memories.ts`).

### 2026-12-30 - 07e65bb

Wired AssemblyAI, Sentry and the local reconstruction format behind off-by-default switches; Supermemory search followed in `a257513` (actions, scheduling; `convex/voice.ts`, `convex/search.ts`).

### 2026-12-30 - 0b375ab

Rebuilt the interface around a real, credited lounge scan with invented example memories on a line of years.

### 2026-12-30 - 696d5cc

Rooms keep their scenes and photos privately as dated versions, and people can join through single-use invitation links in `d4bd5ab` (file storage, HTTP actions, membership checks; `convex/assets.ts`, `convex/invitations.ts`).

### 2026-12-30 - 5e727da

Memories can carry original photos, suggested corrections and second accounts of the same moment; search covers every scene (`17897d4`) (`convex/evidence.ts`, `convex/corrections.ts`).

### 2026-12-31 - 94b40e7

Texts sent through Photon 2.0 webhooks arrive as suggestions for review, from people only (HTTP actions; `convex/photon.ts`, `convex/http.ts`).

### 2026-12-31 - d83af4a

Configured free development accounts for the partner services and user-scoped Composio connections, with all provider calls held off (`convex/cloudProvider.ts`).

### 2026-12-31 - b264f56

Real photos were reconstructed into a room on this computer and opened in the viewer; the viewer now waits until a new scene has actually drawn.

### 2026-12-31 - 2f2a628

Added an in-app guide and report reader for local room builds, showing which photos were placed and what to retake.

### 2027-01-01 - 053ebd1

Deployed the live app to Vercel with a Convex production backend and WorkOS sign-in. Choosing photos on Build your room now uploads, builds, tracks and opens the room inside the app on a local checkout; hosted building stays off (`src/app/build-room/page.tsx`, `src/server/local-build/jobs.ts`).

### 2027-01-01 - a84b236

Added 148 credited real-room test photos so teammates can test building from a fresh clone (`test-photos/README.md`).

### 2027-01-01 - 6c6e43c

Build your room now estimates total build time for the chosen photos and warns before the 45 minute limit. A 63-photo living room built through the app in 21.5 minutes with 20 photos placed.

### 2027-01-01 - b3472c6

One photo is now enough: Build your room turns it into a 3D room in about 6 seconds with a local Depth Anything V2 Small model (Apache-2.0), leaving unseen space dark. The live app opens a credited example room built this way from the home page. 8 or more overlapping photos still reconstruct a room you can move through; 75 living-room photos built in 24.5 minutes with 36 placed (`scripts/photo_to_room.py`, `src/components/room/generated-room.tsx`).

### 2027-01-01 - 7f5b529

Anyone on the live app can now choose one photo and see it as a room seconds later: depth runs in the browser (quantized Depth Anything V2 Small via onnxruntime-web), the photo is never uploaded, and the room opens from the photo's own viewpoint with only a small turn so it never shows a broken side view. The home page leads with Turn a photo into a room; scene files and advanced tools fold away. The start view's new optional turn limit is stored by Convex (schema, mutation validators; `src/lib/photo-room.ts`, `convex/worlds.ts`).

### 2027-01-01 - 31c31ca

Several photos now become the same room in different years. Each photo gets a year, is built in the browser, and takes its place on the line of years; dragging along the line fades from one year to the next. Signed in, all of them are kept at once as private dated scenes with their original photos (mutations, file storage; `src/components/room/photo-rooms.ts`, `src/components/scenes/keep-photo-rooms.tsx`, `convex/worlds.ts`). Checked with real photos in a browser and against a simulated backend, not yet with a live account.

### 2027-01-01 - 1f0acbb

A room's owner can now delete the room, or one scene in it, with everything people put there, after a question that counts what goes. The room closes at once; scheduled Convex mutations then erase it in parts, including stored files and the copies at Supermemory and AssemblyAI (`convex/erase.ts`, `tests/erase.test.ts`). Checked against a simulated backend and in a browser with stand-in sign-in, not on the live app.

### 2027-01-02 - arrivals

Walked the visitor's path on a desktop and a phone and fixed what got in the way. Between choosing a photo and seeing its room, the lounge used to stay on screen under the words "Your photo, as a room"; now it blurs, the steps show, and the caption waits until the new room is drawn (`src/components/room/making-room.tsx`). Going back to the lounge no longer shows the photo room's points from the lounge's camera for a few seconds: a still of the room stands until the lounge is drawn, then fades (`src/scene/engine.ts`). On phones the Closer and Farther buttons moved into the form instead of over its words, the hint says Tap, the line of years fades at its end instead of cutting off, and the room's secondary buttons are quieter. Checked with real photos in a browser with software graphics, not on a phone's GPU.

### 2027-01-02 - story and partners

The README now opens with what Afterimage is for and how to try it in a minute, with a table of what each partner does. `docs/SPONSORS.md` was rewritten to explain each partner in depth: what it does for the person, how it is built, how it keeps to privacy and the free plan, and what has been verified. Its old running setup notes moved to `docs/BUILD-LOG-ARCHIVE.md`. New evidence recorded there: two test accounts used the live site on 2027-01-01 (room, accepted invitation, memories indexed and then removed from Supermemory, whose account was checked on 2027-01-02 and holds that namespace with 0 documents); a real AssemblyAI transcript on development; live reports in Sentry. `docs/DEMO-SCRIPT.md` is a 3-minute walkthrough with the preparation it needs, including Photon's sender setup on the free shared line.

### 2027-01-02 - record a memory

In a kept room, **Record a memory** now stands beside **Add a memory**, instead of only inside the Find a memory panel. It records at the spot in view and, once kept, opens the panel on the recording with its AssemblyAI button (`src/components/memories/record-memory.tsx`, recorder moved to `src/components/recorder.tsx`). Checked with component tests (jsdom and Testing Library, a stand-in microphone and backend: records, stops, uploads with the codec stripped from the type, opens the panel; refused microphone, failed save and missing spot explained) and with a real recording: the public-domain Apollo 11 clip played into headless Chrome's microphone, recorded by its MediaRecorder as WebM/Opus and passed byte for byte through the upload and playback functions in the simulated backend. Not yet tried signed in on the live site.

### 2027-01-02 - faster photo rooms, quieter monitoring

- The depth model now runs in a worker (`ort.env.wasm.proxy`), so the page keeps saying how far a photo has got. Measured on the same photo, local build, headless Chrome: 55 s before, 46 s after.
- The 27 MB model starts downloading when someone points at or focuses **Choose photos**, or drags a file in, and not on Data Saver.
- `/api/monitoring` drops reports from automated browsers (HeadlessChrome, bots, crawlers). Every `built-in-room` report in Sentry came from AWS addresses within a minute of a production deploy, and none could be made from a person's browser. Covered in `tests/monitoring.test.ts`.

### 2027-01-02 - delete my account

- **Delete my account** in the People panel. It says what goes first: owned rooms (and whether others lose them), rooms the person will leave, the Drive link and the sign-in.
- Order: Composio connections (`cloudProvider.forget`), then rooms (`account.forget`, ten a call, repeatable), then the WorkOS user (`src/app/api/account/route.ts`). Same-origin only. Failures report `account.failed` with the step name only.
- Verified by 10 tests (backend, route order and refusals, UI). Not yet run by a real signed-in account on the live site.

Earlier long-form notes: [docs/BUILD-LOG-ARCHIVE.md](docs/BUILD-LOG-ARCHIVE.md).
