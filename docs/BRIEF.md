# Afterimage | Build brief for coding agents

Start here. This is a greenfield build, not a request for another plan, slide deck or demo script. Inspect the working directory before writing. Preserve existing work. If empty, scaffold the application. Implement the first working slice below, test it, then continue down the checklist. Report blockers honestly. Nothing in this file implies the integrations already exist.

## The product

Revisit places that time took away. Turn old photos into a place a family can explore, annotate and correct together. A relative can add a recording about the dining table. Someone else can ask “Where did we open Christmas presents?” and move to the right spot, in the right year, with the original recording available.

The space itself is the interface. No globe, geographic pins, social feed, furniture planner, generic dashboard or chatbot homepage. A map of childhood stories already exists in the Build Break gallery. Our distinction is walking through the same remembered place across time, with original evidence behind each story. Do not promise exact recovery of unseen geometry.

## First working slice — do this before expanding scope

1. Start Next.js App Router with strict TypeScript, Tailwind and pnpm. Use one lockfile. Initialize Convex and add scripts for dev, lint, typecheck, test and build. Keep all provider keys server-side. Write a README with exact commands and an .env.example with names only.
2. Prove the viewer first. Load one authorized local SPZ Gaussian splat using Three.js and Spark in a client-only component. Allow orbit, a bounded first-person camera, reset and click-to-focus. Implement loading, empty, error and unsupported-WebGL states. If no asset is available, implement a local file picker and an explicitly labeled synthetic test scene. Never pass a mock off as a reconstruction.
3. Validate a real Atlas draft from overlapping photographs of one room. Check key access, estimated cost and user approval before paid calls or uploading private media. Save the output to private storage. Reopen it by ID after refresh without paying again. If blocked, build the adapter and test against fixtures; report exactly what remains unverified.
4. Let a member select a spot, save a note, reload and focus that note again. Confirm a second authorized browser sees it without refreshing. Confirm a nonmember cannot fetch it.
5. Add the second dated scene and switch between them. Only then add voice, semantic retrieval and external messaging. Do not block viewer startup on any AI service.

## Visual direction — non-negotiable

Think “stepping inside a memory,” not a photorealistic real-estate listing. Use the actual splats, not a polished stock image behind fake controls. Retain the grain and gaps in sparse captures. Let edges dissolve softly into charcoal; leave uncaptured space dark rather than inventing detail for visual polish. Preserve sharp photographed regions. Never treat blur as a reliable confidence score.

The room fills the viewport. Keep a small place name and date, a reset-view action, a quiet bottom timeline with dated stops, and a compact search or record action. Hide editing tools until needed. A selected object opens a small panel with source, author, date, original photo or audio, and correction action. Keep labels legible against changing backgrounds. Offer keyboard navigation, a list alternative to spatial targets, touch controls and reduced motion. Use short fades between years; optional subtle particle transitions only after performance is stable.

## Features and boundaries

- P0: one private shared place, two saved eras, real photo ingestion, asynchronous generation, explorable cached scenes, source-linked hotspots, synchronized annotations and contributor permissions.
- P1: voice notes with editable transcripts, semantic search that moves the camera, incoming iMessage contributions, review of conflicting accounts and approval of new versions.
- P2: cloud imports, animated photo derivatives, richer capture guidance, optional processing sandboxes. Cut these first. Do not train a model, attempt continuous 4D interpolation or simulate an entire house from a single photograph.
- Capture dates can be approximate or unknown. Separate the date a memory describes from its upload date. Do not mix photos from incompatible eras in one reconstruction.
- Keep originals, personal recollections and AI inference distinct. Preserve contradictory memories with attribution. A correction can change a note immediately; geometry changes create a new version after explicit approval. Do not claim the scene changes if only a note changed.

## Architecture

Browser: Next.js + React + TypeScript, Tailwind, selective shadcn/ui primitives. Three.js + Spark for splat rendering. Vercel is the deployment target. Convex is the source of truth for access, metadata, jobs and reactive updates. Private Cloudflare R2 stores originals and large scene files; persist object keys, not expiring links. Issue short-lived authorized URLs. Gemini is the proposed multimodal analyzer, not the authority on what happened.

Atlas by World Labs is the reconstruction provider, not a sponsor. Use Atlas, not Marble. Read the current API docs before implementing. Start with 8–16 overlapping views if available. With sparse inputs, request more photos or generate supplementary views with explicit provenance. Use images2PosedRGBD for poses and depth, atlasGenerate with depth for optional missing views, then posedImages2Splats. Validate compatible dimensions, camera conventions, coverage and duplicated objects. Start with refine=false. Prior planning estimate: $0.50 draft and $5 refined for the splat stage alone; check current pricing. No automatic paid refinement or blind paid retries.

Generation flow: authorize → validate uploads → store immutable sources → group by room and era → pose → inspect coverage → request additional evidence or approval → generate draft → persist SPZ and scene metadata → mark ready. Run transcription and media analysis independently. Use durable jobs, not a browser request waiting for completion. Persist provider operation IDs, request fingerprints, attempt counts, stage and errors. Poll via scheduled jobs or verify callbacks. Deduplicate submissions, use bounded backoff for transient errors, and reconcile unknown outcomes before retrying. Cancellation prevents publishing late results. Preserve the last good version on failure.

Three.js: store local XYZ and camera pose per anchor per version. Use a depth or collision proxy for picking; if unavailable, provide manual depth adjustment and save the viewpoint. Never guess coordinates from model text. Different reconstructions have different origins: use matched landmarks and a validated transform, otherwise switch to saved equivalent viewpoints. Unload old GPU resources. On weaker devices reduce pixel ratio and asset size; use a source-photo fallback if rendering fails.

## Sponsor choices and responsibilities

Use real integrations with clear boundaries. Do not install packages to inflate the sponsor count.

| Priority | Partner | Responsibility |
| --- | --- | --- |
| Core | Convex | Reactive workspace data, memberships, jobs, anchors, corrections and activity |
| Core | WorkOS | Sign-in and identity; enforce membership and roles inside Convex |
| Core | Mastra | Coordinate analysis and coverage checks, suspend for user input, resume approved generation. Convex owns job state; do not build two retry loops |
| Search | Supermemory | Index approved stories and transcripts in a separate namespace per workspace. Map results back to authorized Convex records and actual anchors |
| Voice | AssemblyAI | Transcribe uploaded recordings; preserve the original, allow edits and retry without losing audio |
| Contributions | Photon | Accept opt-in iMessage photos and voice notes from paired senders. Verify events, deduplicate, route to an inbox for approval. Keep web upload functional without Photon |
| Reliability | Sentry | Track viewer errors, load times and failed jobs without media, transcripts, identifying details or signed URLs |
| Optional | Hedra | Animated derivative of a permitted photo, clearly labeled and separate from the original |
| Optional | Composio / Daytona | User-selected cloud imports / isolated media preprocessing only when needed |
| Optional | Revyl / Entire | Regression testing / development checkpoints if useful; exclude secrets and private evidence |

Use small Mastra tools for reconstruction, memory indexing, conflict review and spatial search. Separate agents only if needed. Search returns a version ID, hotspot ID and source excerpt. Recheck access before navigating. If no evidence exists, say so. If ambiguous, show choices. Do not send unrelated private material to an LLM.

## Convex data model

Every private record must resolve to a workspace. Index by workspace plus parent record as appropriate.

- users: verified identity; workspaces: owner, name; memberships: user, workspace, owner/editor/viewer role.
- worlds: workspace, title, active version; worldVersions: world, era label, approximate date, scene asset, saved view, optional transform and parent version.
- assets: storage key, type, hash, capture date, uploader, provenance, parent sources, processing state.
- memories: author, date, text, transcript, source IDs, evidence type, revision; hotspots: version, memory, XYZ, camera pose, label.
- generationJobs: version, input fingerprint, provider operation, stage, attempts, approval, error, output.
- contributions: sender mapping, external event ID, assets, review state; corrections: target, proposed change, source, reviewer, decision; activity: actor, action, timestamp.

Authorize every query, mutation, download and search on the server. Validate file type and size. Never commit media, private data, credentials or .env files. Remove stale search entries when content changes or is deleted. Do not grant access based only on a sender-supplied workspace ID.

## Build order and tests

- [ ] Day 1: renderer + real draft feasibility. Record device, asset size, load time, frame rate and visual limitations.
- [ ] Day 2: protected storage, generation lifecycle, timeline, saved anchors. Verify reload, failed jobs, cancellation and duplicate events.
- [ ] Day 3: collaboration, correction review, transcription, search. Verify two sessions, revoked members, wrong-era results and missing evidence.
- [ ] Day 4: Photon intake, mobile controls, performance and optional integrations. Test unavailable providers and repeated webhook delivery.
- [ ] Day 5: regression checks, production build, README, setup and partner evidence. Remove placeholders from user-facing paths. Document remaining limitations.

Build Break Week 3 target: Dec 30, 2026–Jan 3, 2027, deadline Sunday 11:59 PM Pacific. Verify current rules before submission. Convex plus at least one partner, public GitHub repository and live URL are needed for entry. Maintain hackathon.md with evidence from actual code and tests, not planned capabilities. Do not publish, submit, purchase credits or expose private material without owner approval.

## References

- https://buildbreak.sh/ and https://buildbreak.sh/gallery?week=all
- https://github.com/waynesutton/buildbreak/tree/main/skills/buildbreak
- https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/references/partners.md
- https://docs.atlas.worldlabs.ai/quickstart
- https://docs.atlas.worldlabs.ai/scene-to-splats
- https://docs.atlas.worldlabs.ai/posed-images-to-splats
- https://sparkjs.dev/docs/loading-splats/
- https://docs.convex.dev/ and https://workos.com/docs
- https://mastra.ai/docs/workflows/suspend-and-resume
- https://supermemory.ai/docs/ and https://www.assemblyai.com/docs/
- https://photon.codes/docs/beta/messaging/imessage/media

At handoff, list implemented paths, commands run, passing and failing tests, untested provider calls, keys still needed by name only, and the next concrete step.
