# Sponsor setup

This file is a record in date order, so later sections replace earlier ones. On 2026-12-29 the owner decided to have the core product built before the remaining integrations, and allowed photo tests again.

## Spending constraint
The owner requires zero spending. No payment methods, purchases, paid plans, credits or paid API calls are authorized. External generation is disabled. Stop at any billing requirement.

## Configured
- Convex cloud development project: https://dashboard.convex.dev/t/dat-nguyen-af1f4/afterimage
- Convex-managed WorkOS development environment: callback `/auth/callback`, sign-in `/sign-in`, session proxy and client token bridge.
- Credentials were provisioned into ignored `.env.local`; do not copy them to documentation or Git.
- Workspace creation and reads require identity; reads also require current membership.
- Mastra capture-review workflow runs locally with no model or provider calls. It returns review guidance, not actual image coverage analysis. Convex remains the future owner of durable generation jobs.

## Not yet verified
Interactive WorkOS sign-in, live authenticated Convex browser queries, shared sessions and sign-out UX. Test these before using private material.

## Deferred
AssemblyAI, Photon and Sentry are not configured. Supermemory is configured but has made no calls. Atlas and R2 are not sponsors and are not connected. No media has been uploaded and no generation has run.

## References
https://docs.convex.dev/auth/authkit/add-to-app
https://github.com/workos/authkit-nextjs
https://mastra.ai/docs/workflows/overview

## Verification update
Hosted WorkOS sign-in is browser-verified; completing email sign-in still needs the owner. Fixed the SDK's `NEXT_PUBLIC_WORKOS_REDIRECT_URI` setting. Convex memory operations are deployed to development with membership and role enforcement; five automated tests pass. No paid integrations or private media were used.

## Integration phase update (before testing)

Owner requested integration first, testing second, improvements third. No new provider calls have been made.

- Convex / WorkOS: development configuration exists; authenticated browser save/reload still unverified.
- Mastra: local advisory workflow exists.
- AssemblyAI: server adapter for approved audio submission and transcript polling added. Missing free account/key, durable job wiring and audio UI. Not active.
- Supermemory: workspace-namespaced indexing/search adapter added. Superseded by the Convex implementation described below; the adapter in `src/server/integrations/memory-search.ts` is unused.
- Composio: server-side user-filtered connection discovery adapter added. Missing free account/key and user OAuth/import flow. Not active.
- Photon: raw-body signature verifier added from current Spectrum docs. Missing project/signing secret, paired sender records, replay deduplication and inbox handler. No webhook is exposed.
- Sentry: opt-in sanitized server event adapter added. Missing free project/DSN and event hooks. No default instrumentation, private content or URLs are sent.
- Daytona: SDK installed; sandbox execution remains blocked pending confirmed non-billable allowance. Package presence is not a working integration.
- Hedra: no verified no-cost API allowance; blocked, no generation adapter or calls.
- Revyl / Entire: not configured. These are development tools, not user-facing app capabilities. Entire capture must exclude credentials and private conversation content before enabling.

Adapters alone do not count as shipped app features. No new sponsor belongs in the verified partner list yet. Free-access environment flags default off and do not prove an allowance exists; an owner must configure a real free account without billing before enabling them.

## Local room reconstruction integration

`scripts/reconstruct_room.py` implements a CPU-only COLMAP pipeline from source JPG/PNG photos through feature extraction, matching and sparse reconstruction into `room.room.json`. The viewer has a validated local point-scene import path. The Python environment is installed and ignored by Git. It has since run on two public photo sets, and the results opened in the viewer. It has not run on a room of our own. It produces measured sparse points, not trained Gaussian splats or invented missing surfaces.

## Current account and application wiring status

- Supermemory: Afterimage workspace created on the Free plan. API key and confirmed-free flag saved directly to ignored `.env.local`; no key value printed or committed. No indexing/search calls have run. The data lifecycle and room search UI were added later, as described below.
- Sentry: signup submitted with US data region. Verification email was retrieved through the connected Gmail account. The first link had expired; a fresh link was requested. Final verification/project/DSN remain unconfirmed.
- AssemblyAI: email signup returned "You are not authorized to perform this action." No account or key confirmed.
- Existing browser: owner requires using the same signed-in browser. Its browser-control runtime currently crashes before executing commands. Do not substitute a separate browser without a new instruction.
- Connections screen at `/connections` uses an authenticated endpoint exposing only configuration presence, names and setup status, never values.
- Mastra capture review is wired through an authenticated same-origin route; Sentry receives sanitized failure codes for unexpected failures, not for signed-out visits, and only when its free project is explicitly configured.
- Composio connection discovery has a signed-in, room-authorized route returning a count, never raw connection credentials. OAuth/import remains pending.

No additional sponsor is claimed as end-to-end verified. No purchases, payment methods or upgrades were made.

## Supermemory application integration update

Supermemory credentials and the confirmed-free flag are configured locally and on the Convex development backend without printing values. `convex/search.ts`, `searchQueue.ts` and `searchProvider.ts` wire explicit owner opt-in, workspace/version-scoped search, transactional index work and correction/deletion cleanup. The room has a semantic-search panel. Results map only to current authorized Convex records and matching revisions; provider excerpts are not treated as source truth. A failed job waits for an explicit retry while the jobs behind it continue. Disabling queues removal of tracked documents, and each tracking row goes once its copy is removed. No workspace was opted in and no indexing/search API calls have run. Functional verification remains pending.

Browser recovery: the bundled Node executable runs; the browser tool crashes before executing even a basic command. Restarting the isolated `node_repl` helper closed its MCP transport, which did not reconnect in this session. Browser skill folders are empty despite packaged diagnostic docs being present. An app restart is the next recovery attempt; do not substitute a separate browser.

## Integration port after GitHub pull

Pulled main through d181ff2 before continuing. Preserved the unfinished local integration batch on codex/integration-wip-snapshot, then ported compatible pieces onto the new room architecture. The new scan, scene engine, memories UI, shared access helpers and existing data model were retained. Voice and Photon features appear within the scene side panel; contribution fields extend the existing planned table rather than replacing it.

Voice storage/playback, viewpoint anchors, durable transcription and transcript edits are wired. Photon text verification, pairing, deduplication and review are wired; attachment intake remains pending. Composio OAuth connection links and sanitized Sentry reporting are wired. All remain live-provider unverified; free accounts/credentials are missing except Supermemory. No new keys were found in the authorized provider-onboarding Gmail search; only Sentry verification messages were present. The same-browser tool remains unavailable, so those signup flows could not be completed.

Static TypeScript and lint checks pass. No photo tests, functional provider calls or spending occurred during the port. See FREE-ACCOUNT-SETUP.md for configuration requirements. Further integration ideas remain deferred until current connections can be verified.
