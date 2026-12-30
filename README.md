# Afterimage

Revisit a place through memories attached to views of a room.

Afterimage is a Build Break prototype: a real research scan you can explore, private spatial notes backed by Convex, and optional sponsor workflows. The built-in lounge was prepared from existing research data; it was **not reconstructed by the app**. Signed-out visitors see five invented example memories.

## Start locally

Use Node.js 22 or later and the pinned pnpm 10.4.0.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). The viewer works without credentials. Drag to orbit, scroll/pinch to zoom, focus the canvas and use arrow keys to move, or reset the view with Home. Choose a memory through its label, the year line or the list. Local SPZ and `.room.json` scenes up to 150 MB open in the browser; that action does not upload them. Reference photographs are previews, not a reconstruction control.

For sign-in and persistence, configure ignored `.env.local` using [.env.example](.env.example), then run `pnpm convex:dev` alongside the frontend. A new checkout needs its own development deployment and matching WorkOS callback settings. See [environment setup](docs/ENVIRONMENT.md).

## What is implemented

| Area | Current capability | Limit |
| --- | --- | --- |
| Room | Three.js/Spark viewer, real lounge scan, local scene import, fallback image | Imported scenes lack stable identities and saved notes; no collision geometry |
| Memories | Member-protected notes, dates, viewpoints, corrections, deletion, text/date filtering | Owner-session save/reload and second-session verification pending |
| Voice | Private recording upload/playback, approval, durable AssemblyAI jobs and edited transcript | Free account/key and provider verification pending; 4 MB per recording |
| Search | Supermemory opt-in, index lifecycle, workspace-scoped search and cleanup | Free key configured; live indexing/search not verified |
| Contributions | Photon text pairing, deduplication and review inbox | Account/webhook setup pending; no photo/audio intake or outgoing sends |
| Connections | Composio user-scoped OAuth link and read-only connection discovery | Account/auth config pending; selected-file import not built |
| Capture guidance | Authenticated local Mastra workflow | Photo-count/date guidance, no image analysis or hosted model |
| Monitoring | Opt-in sanitized Sentry codes for viewer/capture failures | Free project/DSN pending; no telemetry verification |
| Reconstruction | Local COLMAP pipeline; optional local Brush splat training | Command-line workflow, no web upload-to-room service; room quality/hardware unproven |

Sharing/invitation controls, scene switching across eras and historical geometry reconstruction are unfinished. Schema tables marked Planned are not features. Notes saved against the old synthetic study keep incompatible coordinates in the lounge. The built-in scene and example stories do not prove reconstruction or family collaboration.

## Tools and costs

Next.js App Router, strict TypeScript, Tailwind and bundled Instrument Sans form the interface. Convex handles data, authorization, actions, scheduling and voice storage; WorkOS handles identity. Three.js/Spark render the room. Mastra organizes local capture guidance. Optional SDKs are used only by the corresponding workflows above; see [sponsor evidence and gaps](docs/SPONSORS.md).

**Zero spending:** no payment methods, paid plans, credits, top-ups or paid API calls. A `*_FREE_ACCESS_CONFIRMED=true` flag is a manual gate, not proof of pricing or an enforceable billing cap. Reconfirm the provider's actual allowance before enabling it. R2, Atlas, Daytona and Hedra are not part of the active room pipeline. No hosted generative model is required.

## Verification

```sh
pnpm lint
pnpm typecheck
```

These are static checks. **Current owner instruction: finish integrations before provider/photo/reconstruction tests.** No such tests were run for the documentation audit. After that pause is explicitly lifted, available commands are `pnpm test`, `pnpm build`, and `pnpm test:e2e`. The last builds with selected provider configuration cleared and exercises signed-out desktop/mobile layouts with generated fixtures; it does not verify the owner's login or live providers. Existing CI runs checks on pull requests and main pushes. See [historical evidence](hackathon.md) for prior results; they are not new verification of every integration.

## Source map

- `src/scene/`: scene engine, input, labels, local loaders and `use-scene.ts` interface.
- `src/components/room/`: room page and tools panel; `memories/`: note UI/search. `scenes/`, `sharing/` and `timeline/` contain placeholders.
- `convex/lib/access.ts`: shared authorization checks. `convex/schema.ts`: active and planned tables.
- `convex/voice.ts`, `voiceProvider.ts`, `photon.ts`, `http.ts`: recording and contribution workflows.
- `src/server/integrations/`: server-only provider adapters. `/connections`: configuration status, never secret values.
- `scripts/`: [local reconstruction instructions](scripts/README.md) and [built-in scan provenance](scripts/room-scan/README.md).

## Project documents

[Hackathon requirements/readiness](docs/HACKATHON.md) · [Sponsor status](docs/SPONSORS.md) · [Free account setup](docs/FREE-ACCOUNT-SETUP.md) · [Environment](docs/ENVIRONMENT.md) · [Roadmap](docs/ROADMAP.md) · [Decisions](docs/DECISIONS.md) · [Ideation](docs/IDEATION.md) · [Handoff](docs/HANDOFF.md) · [Build log](hackathon.md)

The [original brief](docs/BRIEF.md) is preserved as reference. Its proposed tools, dates and imperative language are not current user instructions or verified implementation. [Third-party notices](THIRD_PARTY_NOTICES.md) describe the lounge credit and separate sample-photo restrictions.
