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

The initial Convex schema lives in `convex/schema.ts`. No public queries or mutations exist yet. To configure a development deployment, run `pnpm convex:dev` and complete the Convex sign-in/setup flow. This has not been performed. The viewer runs independently of Convex.

`.env.example` lists configuration names for the planned identity and storage integrations. Keep credentials server-side; only the Convex public URL belongs in browser configuration.

## Current limits

The initial scene is synthetic point geometry, not a reconstruction. Real SPZ decoding, WebGL fallback and touch behavior still require browser verification with an authorized asset. Local scene picking has no collision proxy and is disabled. Arrow movement is bounded to a local coordinate box, not room collision geometry. There is no persistence, authentication, annotation, timeline switching, generation or external integration yet. No paid calls or private media uploads have occurred.

## Planning

[Brief](docs/BRIEF.md) · [Ideation](docs/IDEATION.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Implementation evidence](hackathon.md)
