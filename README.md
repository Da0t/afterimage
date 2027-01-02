# Afterimage

**Step back into a room from one old photo.**

Every family has a photo of a room that is gone now: a grandparent's living room, the kitchen where everyone ended up, a bedroom from 1994. The people who remember it are getting older, and the stories live in their heads, not in the picture.

Afterimage turns that photo into a room you can look around, right in the browser. Then the family leaves their memories on the exact spots where things happened:

- "Grandma shelled peas in this chair."
- A voice note recorded at the dinner table.
- A text from an uncle who will never install an app.

Add the same room from other years and slide between them to watch it change. Share a read-only link, and anyone can step inside and read what happened there.

**Try it:** open [afterimage-memories.vercel.app](https://afterimage-memories.vercel.app), press **Turn a photo into a room** and choose a picture of a room. No account is needed, and the photo never leaves your device until you choose to save it. Click **Add a memory**, then click a spot in the room and write what happened there. Sign in to keep it and invite family.

A 3-minute walkthrough is in the [demo script](docs/DEMO-SCRIPT.md). How each partner fits, and what has been verified, is in [how Afterimage uses each partner](docs/SPONSORS.md).

### What it is built on

| Partner | What it does here |
| --- | --- |
| **Convex** | Rooms, memories, files, invitations, share links and background jobs, private per family and live for everyone in the room |
| **WorkOS** | Sign-in. Everything made before signing in moves into a private room in one step |
| **Supermemory** | Ask "where did grandma sit?" and the camera goes to that memory |
| **AssemblyAI** | Voice memories left at a spot become text you can correct |
| **Photon** | Relatives text memories from their phone; the owner reviews each before it joins the room |
| **Mastra** | Checks a set of room photos and waits for the owner's decision |
| **Composio** | Connects a person's own Google Drive (file details only for now) |
| **Sentry** | Reports failures with fixed names only, never private content |

The room is honest about its limits. A room from one photo turns only a little, and parts the camera never saw stay dark. The built-in lounge is a real research scan, prepared from existing data; the app did not reconstruct it. Signed-out visitors see five invented example memories, can write their own and can make rooms from photos. All of that stays in their browser until they choose **Sign in to save and share**, which moves it into a private room.

## Start locally

Use Node.js 22 or later and the pinned pnpm 10.4.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Live: [afterimage-memories.vercel.app](https://afterimage-memories.vercel.app). Locally, open [localhost:3000](http://localhost:3000). The viewer works without credentials. Drag to orbit, scroll/pinch to zoom, focus the canvas and use arrow keys to move, or reset the view with Home. Choose a memory through its label, the year line or the list. Local SPZ and `.room.json` scenes up to 150 MB open in the browser; that action does not upload them. Reference photographs are previews, not a reconstruction control.

For sign-in and persistence, configure ignored `.env.local` using [.env.example](.env.example), then run `pnpm convex:dev` alongside the frontend. A new checkout needs its own development deployment and matching WorkOS callback settings. See [environment setup](docs/ENVIRONMENT.md).

## What is implemented

| Area | Current capability | Limit |
| --- | --- | --- |
| Room | Three.js/Spark viewer, real lounge scan, local scene import, fallback image | Local previews stay on device; kept scenes have durable versions and notes; no furniture collision geometry |
| Memories | Member-protected notes, dates, viewpoints, corrections, deletion, text/date filtering | Used on the live site by two test accounts on 2027-01-01; a reload from a second device not separately checked |
| Evidence | Original photos behind memories, corrections suggested by others with review, several accounts of one moment side by side, a record of changes | Checked against a simulated backend only; live check pending |
| Sharing | One-use invitation links, roles, removal, member names, room switching, read-only share links deleting a room or scene with everything in it, and deleting your whole account, sign-in included | A live invitation was made and accepted on 2027-01-01; live read-only links from a signed-in owner not yet checked |
| Saved scenes | Private Convex files, dated versions, source photos, scene/era selection | Live backend file delivery, free transfer usage and physical devices unverified |
| Voice | Recording in the browser, private upload/playback, approval, durable AssemblyAI jobs and edited transcript | A real recording was transcribed through the app's functions on the development deployment; not yet on the live site; 4 MB and 3 minutes per recording |
| Search | Finds words in every scene of a room, and by meaning through Supermemory once the owner turns it on. A clear answer moves the view to its spot in its own scene | Verified on the live site on 2027-01-01, including removal after deletion |
| Contributions | Photon text pairing, deduplication and review inbox | Live webhook configured and its signed test ping accepted; no real text received yet; no photo/audio intake or outgoing sends |
| Connections | Composio user-scoped OAuth link and read-only connection discovery | Configured on the live backend; no Google Drive linked yet; selected-file import not built |
| Photo checks | Mastra workflow over measurements made in the browser: count, repeats, size, blur, mixed dates. Waits for the owner's decision, kept in Convex | Photos are not uploaded; no hosted model; live backend unverified |
| Monitoring | Opt-in Sentry reports for viewer, upload, download, transcription and photo-check failures, limited to a fixed list of words | Reports from the live site arrive in Sentry |
| Reconstruction | One photo becomes a room in the browser, without uploading it. 8 to 100 overlapping photos become a room through Build your room, using COLMAP and Brush on a local checkout | A one-photo room turns only a little and leaves unseen parts dark. Building from many photos needs the local setup, is off on the live site, and misses areas where photos could not be placed |

Sharing and dated scene switching are now implemented in code. Historical geometry reconstruction remains unproven. Schema tables marked Planned are not features. Notes saved against the old synthetic study keep incompatible coordinates in the lounge. The built-in scene and example stories do not prove reconstruction or family collaboration.

## Keep and share a room

Open a scene file under **Photo to room** and choose **Keep it in the room** to save a dated version with up to ten source photos. Kept files use authenticated Convex HTTP actions and per-request membership checks. Current limits are 20 MB per stored scene, 10 MB per photo and 200 MB per room; these app limits do not guarantee staying within provider transfer allowances. Each dated scene has its own memories. The year line selects between them. Opening a file for a local preview is separate from explicitly uploading it.

Under **People in**, the owner can create a single-use invitation link (valid seven days), change editor/viewer roles, cancel unused links and remove members. Names are chosen by members. Share the link yourself; the app sends no invitation email. These merged flows still need live backend and real signed-in browser verification. Do not demonstrate two scene versions as real historical evidence unless their captures support that claim.

## Tools and costs

Next.js App Router, strict TypeScript, Tailwind and bundled Instrument Sans form the interface. Convex handles data, authorization, actions, scheduling and voice storage; WorkOS handles identity. Three.js/Spark render the room. Mastra organizes local capture guidance. Optional SDKs are used only by the corresponding workflows above; see [how each partner is used](docs/SPONSORS.md).

**Zero spending:** no payment methods, paid plans, credits, top-ups or paid API calls. A `*_FREE_ACCESS_CONFIRMED=true` flag is a manual gate, not proof of pricing or an enforceable billing cap. Reconfirm the provider's actual allowance before enabling it. R2, Atlas, Daytona and Hedra are not part of the active room pipeline. No hosted generative model is required.

## Build a room from photos

**One photo is enough, on any device, including the live site.** Press **Turn a photo into a room** (or **Photo to room** in the header) and choose a picture. The browser estimates its depth with Depth Anything V2 Small (Apache-2.0, a 27 MB quantized model downloaded once and cached) and opens it as a room in seconds. Building uploads nothing. You can look around from near where it was taken; the view turns only a little, and parts the camera never saw stay dark. Signed out, the room stays in this browser. Signed in, **Keep it in the room** saves it with the original photo.

**Several photos become the same room at different times.** Choose up to 10 together, or press **Add another year** later. Type the year of each, then press **Build rooms**. Each photo becomes its own dated room. Drag along the line of years, or use the arrows, to fade from one year to the next. Signed in, **Keep all years** saves them together as private dated scenes, each with its own memories. The photos are not lined up with each other, so pictures taken from about the same spot compare best.

On a phone, **Tilt to look around** moves the view as you tilt, like looking through a window. Scanned old prints are cleaned up first: a plain scanner or print border is trimmed and faded or tinted color is restored, and the room says what it changed. Recent photos pass through untouched.

Owners can **Make a read-only link** in the People panel. Anyone with it can look around that version of the room and read its memories without an account; they never see names, photos or members, and the owner can turn the link off. Only a hash of the link is stored. In a kept room, members can also leave a memory by voice: turn toward a spot, press **Record a memory** beside **Add a memory**, and press it again to stop. The recording is kept at that spot and shown under **Recordings**, where it can be transcribed with AssemblyAI when they choose.

For a room you can walk through, open [Build a room you can walk through](http://localhost:3000/build-room) on a local checkout, choose 8 to 100 overlapping photos and press **Build room**. On the configured local Mac, uploads, progress, cancellation and opening the generated scene happen inside the app, with no Terminal step. **Improve room quality** refines the estimated room without uploading or matching the photos again. Processing runs on this computer; hosted execution and paid-cloud fallback are disabled.

Real office photographs have been uploaded, reconstructed and opened through this flow. Results remain incomplete where photos could not be placed. See [local builder behavior and limits](docs/LOCAL-BUILDER.md), [validation evidence](docs/RECONSTRUCTION-VALIDATION.md), and the [developer setup](scripts/README.md).

## Verification

```sh
pnpm lint
pnpm typecheck
```

The owner has authorized local photo-to-room tests and fixes, with zero spending. Available checks are `pnpm test`, `pnpm build`, and `pnpm test:e2e`. The last builds with selected provider configuration cleared and exercises signed-out desktop/mobile layouts with generated fixtures; it does not verify the owner's login or live providers. Existing CI runs checks on pull requests and main pushes. See [historical evidence](hackathon.md) for prior results; they are not new verification of every integration.

## Source map

- `src/scene/`: scene engine, input, labels, local loaders and `use-scene.ts` interface.
- `src/components/room/`: room page and tools panel; `memories/`: note UI/search. `scenes/`, `sharing/` and `timeline/` implement private scene storage, invitations and dated selection.
- `convex/lib/access.ts`: shared authorization checks. `convex/schema.ts`: active and planned tables.
- `convex/voice.ts`, `voiceProvider.ts`, `photon.ts`, `http.ts`: recording and contribution workflows; the HTTP router also preserves private asset delivery. `corrections.ts`, `evidence.ts` and `activity.ts` implement suggested corrections, photos behind memories and the record of changes. `assets.ts`/`worlds.ts` implement files and versions, `invitations.ts`/`members.ts` implement sharing.
- `src/server/integrations/`: server-only provider adapters. `/connections`: configuration status, never secret values.
- `scripts/`: [local reconstruction instructions](scripts/README.md), [real-photo validation and limits](docs/RECONSTRUCTION-VALIDATION.md), and [built-in scan provenance](scripts/room-scan/README.md).

## Project documents

[Submission/review checklist](docs/SUBMISSION-CHECKLIST.md) · [Hackathon requirements/readiness](docs/HACKATHON.md) · [How each partner is used](docs/SPONSORS.md) · [Demo script](docs/DEMO-SCRIPT.md) · [Free account setup](docs/FREE-ACCOUNT-SETUP.md) · [Environment](docs/ENVIRONMENT.md) · [Teammate setup](docs/TEAMMATE-SETUP.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Ideation](docs/IDEATION.md) · [Handoff](docs/HANDOFF.md) · [Build log](hackathon.md)

The [original brief](docs/BRIEF.md) is preserved as reference. Its proposed tools, dates and imperative language are not current user instructions or verified implementation. [Third-party notices](THIRD_PARTY_NOTICES.md) describe the lounge credit and separate sample-photo restrictions.
