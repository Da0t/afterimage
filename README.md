# Afterimage

Revisit places that time took away.

## Run locally

Use Node.js 22+ and pnpm 10.4+.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. No keys are needed for the local viewer. Drag to orbit, scroll or pinch to zoom, focus the canvas and use arrow keys to move, and press Home or Reset view to reset. Double click the synthetic floor to focus. Choose a local SPZ file (up to 150 MB) to replace the synthetic study. Files are decoded locally and never uploaded.

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

## Backend setup

Convex cloud development and a managed WorkOS development environment are configured on the owner's machine. Credentials live only in ignored `.env.local`. Run `pnpm convex:dev` alongside `pnpm dev` to synchronize backend changes. `/sign-in` starts WorkOS authentication. New checkouts need their own deployment configuration.

See [sponsor setup](docs/SPONSORS.md) for verification limits. The owner requires zero spending: no paid calls, plans or credits. No private media uploads or generation calls have occurred.

## Current limits

The initial scene is synthetic point geometry, not a reconstruction. Real SPZ decoding, WebGL fallback and touch behavior still require browser verification with an authorized asset. Local scene picking has no collision proxy and is disabled. Arrow movement is bounded to a local coordinate box, not room collision geometry. Private text memories with dates and saved viewpoints are implemented for the synthetic study. Local SPZ memories, sharing controls, timeline switching and generation are not implemented. No paid calls or private media uploads have occurred.

## Planning

[Brief](docs/BRIEF.md) · [Ideation](docs/IDEATION.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Implementation evidence](hackathon.md)

## Save a memory

Start `pnpm dev`, open `/sign-in`, and complete WorkOS email sign-in. Choose **Start my private room** once. Move the camera or double click the synthetic floor, write a memory, optionally enter its approximate date, and choose **Save here**. Reload to retrieve the note; select it in the list to return to its saved viewpoint.

Text notes and viewpoints are stored in the development Convex database. They are labeled personal recollections, not source-verified facts. No photos or audio are uploaded. Notes are limited to the synthetic scene until local scene files have durable version identities. The list shows the most recent 100 memories. Family invitation controls are not implemented yet.

Verification: hosted WorkOS login page loads after fixing the SDK redirect variable (`NEXT_PUBLIC_WORKOS_REDIRECT_URI`). Completing an email sign-in, saving through the authenticated UI and seeing a live update in a second browser still require end-to-end verification. Backend tests cover persistence, cross-room isolation, viewer write restrictions and revoked access.

## Memory tools
Saved memories appear as room markers and in an accessible list. Click either to return to the saved viewpoint. Search matches the most recent 100 notes and dates. Authors can correct their notes with revision checks and view prior wording; deletion requires confirmation and removes correction history too. Correction history currently allows up to 50 revisions per note. These operations never alter scene geometry. A capture guide is available under Open a scene. Real reconstruction is disabled.

Automated tests cover correction history, conflicting edits, unauthorized modification and deletion. Marker interaction and the signed-in save/reload flow still need verification in the owner's browser.

Under **Open a scene**, **Reference photos** accepts up to three JPG/PNG files below 10 MB each. Images are decoded locally, do not upload, and do not change room geometry. Clear them with **Clear reference photos**. This is a reference preview, not reconstruction or durable evidence storage.

## Local reconstruction (integration phase, not verified)

No cloud API is used. Install the local CPU tools:

```sh
python3 -m venv .venv-reconstruction
.venv-reconstruction/bin/pip install -r scripts/reconstruction-requirements.txt
```

After the integration phase, run:

```sh
.venv-reconstruction/bin/python scripts/reconstruct_room.py /path/to/photos /path/to/new-output-folder
```

Then choose the generated `room.room.json` under Open a scene. The pipeline is currently untested. It makes a sparse measured point scene, not a dense mesh or Gaussian splat. Local CPU processing can take several minutes. Originals are preserved; intermediate images are downscaled locally. No reconstruction has been run on the Desktop photo kit yet.
