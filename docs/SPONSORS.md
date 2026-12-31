# Sponsor integration status

Source audit: 2026-12-30. Wired means application code exists; configured means credentials/account were recorded as available; verified means the actual workflow was exercised. These are separate claims. No provider or photo tests ran during this audit.

| Partner | Source evidence | Configuration and verification |
| --- | --- | --- |
| Convex | `convex/schema.ts`, `lib/access.ts`, `memories.ts`, voice/actions/scheduler/storage | Development deployment configured; historical simulated-backend checks; current owner-session acceptance pending |
| WorkOS | `src/proxy.ts`, auth callback, providers and `convex/auth.config.ts` | Development configured; hosted login previously reached; owner save/reload not independently verified |
| Mastra | `src/mastra/`, `/api/capture-review`, `convex/captureReviews.ts`, `src/components/capture/` | Local workflow, no model key; checks measured photos, pauses for the owner and continues after a restart from the record in Convex; tested with the simulated backend, live backend pending |
| AssemblyAI | `convex/voice.ts`, `voiceProvider.ts`, `src/components/voice-notes.tsx`, `/api/recordings/[id]` | Recording, playback, approval, durable submission/polling wired; free account/key pending; provider unverified |
| Supermemory | `convex/search.ts`, `searchProvider.ts`, `searchQueue.ts`, `src/components/memories/use-find.ts` | Free workspace/key configured locally and on Convex dev; opt-in defaults off. Indexing, search, correction and removal pass against the self-hosted Supermemory server 0.0.9 (`tests/search.live.test.ts`); the hosted account is unverified until `pnpm check:search` runs with its key |
| Photon | `convex/photon.ts`, `http.ts`, `src/components/contribution-inbox.tsx` | Signed text webhook, pairing, sender hash, deduplication and review wired; account/webhook pending; current free v2 offering requires an adapter update from legacy Spectrum; provider unverified |
| Composio | `src/server/integrations/cloud-connections.ts`, `/api/cloud-connections` and `/connect` | User-scoped OAuth link and read-only discovery wired; account/key/auth config pending; file import absent |
| Sentry | `src/server/integrations/monitoring.ts`, `/api/monitoring`, `convex/lib/failures.ts`, `src/lib/report-failure.ts` | Viewer, upload, download, transcription and photo-check failures wired; the real SDK is tested against a local stand-in; free project/DSN pending; provider unverified |

## Optional partners without an active integration

Daytona is unnecessary for the current local reconstruction workflow. Hedra has no confirmed no-cost API path and remains disabled. Revyl and Entire are not configured; do not capture credentials or private conversation in checkpoints. Firecrawl, Treg, Instabox, Anchor Browser and Git Cafe are listed in the [organizer partner reference](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/references/partners.md), but no product use is claimed. Do not create unrelated accounts or add packages just to increase a sponsor count.

R2 and Atlas appeared in the original brief; neither is an active storage/reconstruction adapter. Current original voice bytes use Convex storage. The local COLMAP/Brush pipeline uses no paid cloud reconstruction API.

## Safety and free-access gates

See [free account setup](FREE-ACCOUNT-SETUP.md) and [environment locations](ENVIRONMENT.md). Do not infer free usage from possession of a key. Confirm the plan, allowance and absence of billing/auto top-ups first. The app's confirmation flags cannot enforce provider billing caps.

Voice requires explicit transcription approval; preserve original and edited transcripts. Unknown submission results block automatic resubmission. Photon is text-only, with signed events, one-use ten-minute pairing codes and a review inbox; it sends no messages. Supermemory is opt-in and must clean indexed copies on edits/deletion. Composio does not import private media automatically. Sentry omits media, transcripts, identity, signed URLs, stack traces and breadcrumbs; each kind of failure is sent at most once in ten minutes per server process. Failed transcriptions are reported from Convex, once per failure.

## Photon compatibility finding — 2026-12-30

The current free Photon offering points to v2 beta, while this repo implements the legacy Spectrum signature/payload protocol. Keep Photon disabled and align the adapter before registering a new-platform webhook. Legacy credentials and v2 secrets are not interchangeable. See the [manual setup checklist](FREE-ACCOUNT-SETUP.md).

## Current blocker

The existing browser's `node_repl` transport is closed; account automation is unavailable in this chat. Existing authorization to use Gmail remains valid, but connected mail does not by itself restore browser control or guarantee access to authentication codes. Preserve the same browser session. Complete missing free account configuration first, then obtain clearance for the deferred provider/photo verification phase.
