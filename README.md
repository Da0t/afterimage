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

The initial scene is synthetic point geometry, not a reconstruction. Real SPZ decoding, WebGL fallback and touch behavior still require browser verification with an authorized asset. Local scene picking has no collision proxy and is disabled. Arrow movement is bounded to a local coordinate box, not room collision geometry. Workspace backend functions and authentication wiring exist; annotation, timeline switching and generation are not implemented. No paid calls or private media uploads have occurred.

## Planning

[Brief](docs/BRIEF.md) · [Ideation](docs/IDEATION.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Implementation evidence](hackathon.md)
