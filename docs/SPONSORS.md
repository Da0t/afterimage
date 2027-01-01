# Sponsor integration status

Source audit: 2026-12-30. Wired means application code exists; configured means credentials/account were recorded as available; verified means the actual workflow was exercised. These are separate claims. No provider or photo tests ran during this audit.

**Live app (2027-01-01):** https://afterimage-memories.vercel.app runs on Vercel with the Convex production deployment `graceful-leopard-581`. All eight partners are configured there (owner request, 2027-01-01), on the same free accounts as development. Verified on the live deployment: signed-out viewing and the WorkOS sign-in page; a Photon live-app webhook whose test ping the production backend signature-verified; the AssemblyAI and Supermemory keys (read-only calls); the monitoring route accepting a report. Not yet verified: signed-in save/reload, a real iMessage, a live transcription, a live search, a linked Google Drive and a report seen in Sentry. The statuses below describe the development deployment.

| Partner | Source evidence | Configuration and verification |
| --- | --- | --- |
| Convex | `convex/schema.ts`, `lib/access.ts`, `memories.ts`, voice/actions/scheduler/storage | Development deployment configured; historical simulated-backend checks; current owner-session acceptance pending |
| WorkOS | `src/proxy.ts`, auth callback, providers and `convex/auth.config.ts` | Development configured; hosted login previously reached; owner save/reload not independently verified |
| Mastra | `src/mastra/`, `/api/capture-review`, `convex/captureReviews.ts`, `src/components/capture/` | Local workflow, no model key; checks measured photos, pauses for the owner and continues after a restart from the record in Convex; tested with the simulated backend, live backend pending |
| AssemblyAI | `convex/voice.ts`, `voiceProvider.ts`, `src/components/voice-notes.tsx`, `/api/recordings/[id]` | Recording, playback, approval, durable submission/polling wired; key configured locally and on Convex dev; free-access gate enabled; actual transcription verification pending |
| Supermemory | `convex/search.ts`, `searchProvider.ts`, `searchQueue.ts`, `src/components/memories/use-find.ts` | Free workspace/key configured locally and on Convex dev; opt-in defaults off. Indexing, search, correction and removal pass against the self-hosted Supermemory server 0.0.9 (`tests/search.live.test.ts`); on the live site (2027-01-01) a signed-in question opened the right memory, and deleting it took it out of search. The similarity limits rest on three measured questions, until `pnpm check:search` runs with the hosted key |
| Photon | `convex/photon.ts`, `http.ts`, `src/components/contribution-inbox.tsx` | Signed text webhook, pairing, sender hash, deduplication and review wired; Free project and enabled webhook configured; v2 Standard Webhooks/date/project checks deployed alongside explicit legacy mode; live delivery unverified |
| Composio | `src/server/integrations/cloud-connections.ts`, `/api/cloud-connections` and `/connect` | User-scoped OAuth link and read-only discovery wired; fixed-scope developer user-key SDK authentication and metadata-only Google Drive auth config configured on Convex; existing user connection expired; owner deferred Drive consent; only ACTIVE connections count; file import absent |
| Sentry | `src/server/integrations/monitoring.ts`, `/api/monitoring`, `convex/lib/failures.ts`, `src/lib/report-failure.ts` | Viewer, upload, download, transcription and photo-check failures wired; the real SDK is tested against a local stand-in; Next.js project created through the authorized CLI handoff and DSN stored locally; reporting gate enabled; event verification pending |

## Optional partners without an active integration

Daytona is unnecessary for the current local reconstruction workflow. Hedra has no confirmed no-cost API path and remains disabled. Revyl and Entire are not configured; do not capture credentials or private conversation in checkpoints. Firecrawl, Treg, Instabox, Anchor Browser and Git Cafe are listed in the [organizer partner reference](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/references/partners.md), but no product use is claimed. Do not create unrelated accounts or add packages just to increase a sponsor count.

R2 and Atlas appeared in the original brief; neither is an active storage/reconstruction adapter. Current original voice bytes use Convex storage. The local COLMAP/Brush pipeline uses no paid cloud reconstruction API.

## Safety and free-access gates

See [free account setup](FREE-ACCOUNT-SETUP.md) and [environment locations](ENVIRONMENT.md). Do not infer free usage from possession of a key. Confirm the plan, allowance and absence of billing/auto top-ups first. The app's confirmation flags cannot enforce provider billing caps.

Voice requires explicit transcription approval; preserve original and edited transcripts. Unknown submission results block automatic resubmission. Photon is text-only, with signed events, one-use ten-minute pairing codes and a review inbox; it sends no messages. Supermemory is opt-in and must clean indexed copies on edits/deletion. Composio does not import private media automatically. Sentry omits media, transcripts, identity, signed URLs, stack traces and breadcrumbs; each kind of failure is sent at most once in ten minutes per server process. Failed transcriptions are reported from Convex, once per failure.

## Current Photon setup

The v2 receiver now uses `standardwebhooks`, date `2026-07-01`, matching event/header IDs, project checks, human sender/text-only iMessage validation and the existing transactional deduplication/review flow. Legacy Spectrum is available only with explicit `PHOTON_WEBHOOK_PROTOCOL=spectrum-v0`; v2 is the default. A Free project and one `message.received` destination were created. The owner explicitly approved activation and its enabled status was read back from Photon. Its secret is stored in ignored local configuration and Convex development. No line was assigned, no message was sent, and live receipt is not verified. Incoming payloads never choose a workspace; approved pairing remains required.

## Consumer MCP versus product SDK

The supplied Composio consumer credential works with `https://connect.composio.dev/mcp` through the `x-consumer-api-key` header. Read-only MCP initialization/tool listing succeeded. `scripts/composio-connect.mjs` reproduces that connection inspection without executing app tools. This is developer tooling, not Afterimage's multi-user cloud-photo integration. Its key is kept in `.env.composio-connect` and included only in the explicitly requested full private teammate export. The app uses supported developer user-key authentication with fixed organization/project headers and a read-only auth config. No project API key is required in this mode; do not place the consumer key into `COMPOSIO_API_KEY`.

## Current blocker

The existing browser's `node_repl` transport is closed; account automation is unavailable in this chat. Existing authorization to use Gmail remains valid, but connected mail does not by itself restore browser control or guarantee access to authentication codes. Preserve the same browser session. Sentry CLI and Photon approval/API setup worked independently of browser control. Finish remaining app credentials first, then obtain clearance for the deferred verification phase.

## Latest integration checkpoint

Composio developer sign-in succeeded. Its supported user-key SDK authentication, fixed organization/project scope and read-only Google Drive auth config are now configured on Convex. Next.js calls authenticated Convex cloud actions; no project API key is required in this mode. Earlier missing-project-key notes are superseded. AssemblyAI, Photon and Sentry app gates are enabled; the Photon destination is now enabled following explicit owner approval; sender setup and live verification are deferred. Google Drive consent is still needed. The full private export is `.env.team.full`, generated with `node scripts/export-team-env.mjs --full --replace`; it includes provider/developer/consumer API keys as explicitly requested, but excludes browser sessions and consumed handoff codes. Desktop bundle: Afterimage-Team-Setup.zip. Other unconfigured sponsors are not claimed working.

## Merge verification

PRs #11–#13 are consolidated on the sponsor branch. Photon keeps one Standard Webhooks library verifier, explicit legacy selection, matching signed event IDs, project validation and direct-human-text filtering. Memory provenance and correction fields from #11 are preserved. Typecheck, lint and 162 unit tests pass; one live-provider test is skipped. No photo, browser, message, transcription or live search tests ran. Mastra executes the local capture-review workflow without a model key; a hosted Mastra URL is needed only if the owner wants to replace local execution with their hosted service.

## Owner decision after approval review

Owner explicitly approved enabling the existing Photon webhook; PATCH status=enabled succeeded and GET confirmed its project, URL, API date and message.received-only selection. No assignment or message was created. Owner does not need messaging yet, so sender setup is deferred. Owner also declined Google Drive access for now; no Google consent was performed and Composio is configured but unlinked. Both are optional to direct upload and saving room memories. No further account approvals are required for the current direct-upload flow.
