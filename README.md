# Afterimage

Revisit places that time took away.

## Run locally

Use Node.js 22+ and pnpm 10.4+.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. No keys are needed for the local viewer. Drag to look around, scroll or pinch to move closer, and double click or double tap a surface to face it. Click the room to walk with the arrow keys or WASD; Shift and arrow keys turn. Home or Reset view returns to the start. Without signing in, the room holds five invented example memories; pick one in the room, on the line of years or in the list (`/` opens it) to go to it. Choose a local SPZ file (up to 150 MB) under **Open a scene** to replace the built-in room. Files are decoded locally and never uploaded.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
pnpm start
```

`pnpm test:e2e` makes its own production build with every key blanked, then runs signed-out browser checks on it. Run `pnpm build` again before `pnpm start` if you want your own settings back. Install its browser once with `pnpm exec playwright install chromium`, or point `PLAYWRIGHT_CHROMIUM_PATH` at an existing one. GitHub runs all of these checks on every pull request.

## Where things live

- `src/scene/`: the Three.js scene. `use-scene.ts` is the only way in for the interface.
- `src/scene/engine.ts`: camera, picking and drawing, the same for every scene. `splats.ts`, `points.ts` and `lounge.ts` open the three kinds; `labels.ts` keeps the words on their spots.
- `src/scene/upright.ts`, `framing.ts`: level a scan and pick its opening view. `quality.ts` draws less on slow devices.
- `scripts/room-scan/`: where the built-in room comes from, its license and the credit it needs.
- `src/components/room/`: the page around the scene, with one slot per feature.
- `src/components/memories/`, `timeline/`, `scenes/`, `sharing/`: one folder and style file per feature. `sharing/` is an empty slot.
- `convex/assets.ts`: private files, sent and received through `convex/http.ts`. `convex/worlds.ts`: the dated scenes of a room.
- `convex/lib/access.ts`: every membership, role and version check. Use it in each new backend function.
- `convex/schema.ts`: the full data model. Parts marked "Planned" have no code behind them yet.

## Backend setup

Convex cloud development and a managed WorkOS development environment are configured on the owner's machine. Credentials live only in ignored `.env.local`. Run `pnpm convex:dev` alongside `pnpm dev` to synchronize backend changes. `/sign-in` starts WorkOS authentication. New checkouts need their own deployment configuration.

See [sponsor setup](docs/SPONSORS.md) for verification limits. The owner requires zero spending: no paid calls, plans or credits. No private media uploads or generation calls have occurred.

## Current limits

The built-in room is a scan of a lounge from a public research recording, recolored and relit. It is not the user's room, looks the same for everyone, and was not made by this app's photo tools. Opening SPZ and point files and the WebGL fallback message are covered by browser tests that use small generated files. Touch is tested with simulated fingers only. Speed on real phones and graphics chips, and a scan of a real, authorized room, are still unverified. Scans without a clear floor are not leveled automatically. The camera stays inside a box around the scene; it can pass through furniture. Private text memories with dates and saved viewpoints are implemented for the built-in room and for scenes kept in a room. Memories saved in the earlier dotted study keep their old coordinates, so they sit in the wrong places in this room. Sharing controls and generation are not implemented. No paid calls or private media uploads have occurred.

## Planning

[Brief](docs/BRIEF.md) · [Ideation](docs/IDEATION.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Implementation evidence](hackathon.md)

## Save a memory

Start `pnpm dev`, open `/sign-in`, and complete WorkOS email sign-in. Choose **Create my room** once. Choose **Add a memory**, click the spot in the room where it belongs, write it, optionally enter its approximate date, and choose **Save here**. Reload to retrieve the note; pick it in the room, on the line of years or in the list to return to its saved viewpoint.

Text notes and viewpoints are stored in the development Convex database. They are labeled personal recollections, not source-verified facts. Notes belong to one scene and never move to another. The list shows the most recent 100 memories. An invited member can open a shared room, but there are no invitation controls yet, so memberships cannot be created from the app.

Verification: hosted WorkOS login page loads after fixing the SDK redirect variable (`NEXT_PUBLIC_WORKOS_REDIRECT_URI`). Completing an email sign-in, saving through the authenticated UI and seeing a live update in a second browser still require end-to-end verification. Tests in a simulated backend cover persistence, shared rooms, cross-room isolation, viewer write restrictions and revoked access.

## Open your own scan

A file opens level and framed. A scan with a clear floor is leveled by up to 24 degrees and turned over if it is upside down; anything less certain is left as it is. A starting view inside a `.room.json`, or in a `view.json` chosen together with an SPZ, is used as it stands.

Under **Open a scene**, **Open on this view** sets where the file starts, **Level the floor** straightens it from one click on the floor, and **Turn upside down** does that. This device remembers the result for that file, as numbers only. If the browser drops the 3D view, it comes back by itself.

Slow devices get fewer pixels and smaller splats, step by step. To see what a device manages, open http://localhost:3000/?speed, move around, and read the load time and frame rate.

## Keep a scene in the room

Open a scene file, then choose **Keep it in the room**, say when the room looked like that, and optionally add up to 10 of the photos it was made from. The room then opens on its own scene, and memories can be written in it. Keep a second scene from another time and both stand on the line of years: pick one to go there. Each scene shows only its own memories.

- Files are private. The backend checks membership on every request and never gives out a storage address. A removed member cannot fetch a file again.
- A scene can be 20 MB, a photo 10 MB and a room 200 MB, to stay inside Convex's free 1 GB of storage and 1 GB of transfer a month. The browser keeps a copy, so reopening a scene costs almost no transfer. Signing out deletes the copies.
- Type, size and SHA-256 are checked from the bytes that arrive. The backend recognizes a scene by how it starts; only the viewer decodes it fully.
- A scene with memories in it cannot be turned or removed until they are deleted.
- The lounge stands in until a room has its own scene. The owner can then remove it, if it holds no memories.

This was tested on the simulated backend, not yet on a live one. `NEXT_PUBLIC_CONVEX_SITE_URL` is where files are served; when it is empty, it is worked out from `NEXT_PUBLIC_CONVEX_URL`.

## Memory tools
Saved memories stand in the room as short labels, on a line of years, and in a list. When labels would collide, the nearer keeps its words and the other shows only a dot. Pick any of them to return to the saved viewpoint; the rest of the room dims. Search matches the most recent 100 notes and dates. Authors can correct their notes with revision checks and view prior wording; deletion requires confirmation and removes correction history too. Correction history currently allows up to 50 revisions per note. These operations never alter scene geometry. A capture guide is available under Open a scene. Reconstruction runs only on your own computer, as described below.

Automated tests cover correction history, conflicting edits, unauthorized modification and deletion. Marker interaction and the signed-in save/reload flow still need verification in the owner's browser.

Under **Open a scene**, **Reference photos** accepts up to three JPG/PNG files below 10 MB each. Images are decoded locally, do not upload, and do not change room geometry. Clear them with **Clear reference photos**. This is a reference preview, not reconstruction or durable evidence storage.

## Local reconstruction

No cloud API is used. Install the local CPU tools:

```sh
python3 -m venv .venv-reconstruction
.venv-reconstruction/bin/pip install -r scripts/reconstruction-requirements.txt
```

Then run:

```sh
.venv-reconstruction/bin/python scripts/reconstruct_room.py /path/to/photos /path/to/new-output-folder
```

Then choose the generated `room.room.json` under Open a scene. The pipeline has run on two public photo sets: 26 office photos gave 1,476 points, and 11 photos of a building gave 8,309. Both opened in the viewer. It has not run on a room of our own. It makes a sparse measured point scene, not a dense mesh or Gaussian splat. Local CPU processing can take several minutes. Originals are preserved; intermediate images are downscaled locally.
