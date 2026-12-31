# Active handoff

## Latest owner instructions

Finish sponsor integrations/free accounts first, then tests, then improvements. **No spending and no photo/reconstruction tests yet.** Use the existing signed-in browser, with Gmail authorized for provider verification. Do not substitute a new browser/profile. Never print secrets or copy them to Git. Earlier core-first/lifted-pause notes were superseded by the owner's later instructions.

## Checkout and architecture

Repository: `/Users/datnguyen/Desktop/PROJECTS/afterimage`. Branch: `main`. PRs #6 (viewer), #5 (private dated scenes), #4 (sharing) and #7 (sponsor wiring/docs) are consolidated here in that dependency order. The former integration snapshot is preserved by the local tag `archive/integration-wip-snapshot`; it is not an active branch. Fetch before future work and preserve other contributors' changes.

Preserve `src/scene/`, `src/components/room/` and `src/components/memories/`. Never restore old monolithic viewer/memories files over this architecture. Voice/contributions are mounted through `room/integrations.tsx` inside SceneTools. Tables explicitly marked Planned remain provisional, but sharing/scenes/timeline folders now contain real implementations. Built-in lounge is a credited research scan, not app-generated geometry.

## Current status

Convex/WorkOS development is configured; owner-session save/reload remains unverified. Eight partners have app wiring, not all seventeen. Mastra runs locally without a model key. AssemblyAI, Sentry, Photon and Composio credentials are configured with free-access gates enabled. Photon destination is enabled after explicit owner approval; the owner deferred sender assignment and Google Drive access. See SPONSORS.md for the current matrix; older chronological notes below are historical.

The repository is public. No live frontend URL is recorded. Existing `.env.local` is ignored, owner-only readable/writable; see [ENVIRONMENT.md](ENVIRONMENT.md). Documentation audit did not print its values. Keep the brief unchanged as original reference. The merged development schema/functions were synchronized successfully in the subsequent sponsor setup turn with `pnpm exec convex dev --once --typecheck enable --tail-logs disable`. AuthKit homepage remains `http://localhost:3000`. This was configuration/deployment only; live workflow verification is still pending.

## Browser blocker

`node_repl/js` crashed initially; a helper was stopped and subsequent requests return `Transport closed`, including reset. App restart did not recover this chat's transport. No supported reconnect tool is exposed here. Do not repeatedly kill processes or create alternate signup sessions.

Earlier, the original chat workspace `/Users/datnguyen/Documents/ChatGPT/New project` returned EPERM to the bundled Node runtime. A new direct runtime check on 2026-12-30 confirms both that folder and the Desktop checkout are now accessible. Do not repeat folder permission changes as a diagnosed fix. Browser execution, supported reset and the final runtime bootstrap still return `Transport closed` before running code. A reasonable remaining recovery attempt is a fresh chat attached directly to the Desktop checkout, preserving the existing browser and discovering its supported tools there. This is unverified recovery, not a guaranteed fix. Gmail is connected; the latest Sentry confirmation found in mail was sent at 05:43 UTC on December 30 with a two-hour lifetime and is expired. Request a fresh link only when signup UI control works. Gmail authorization does not bypass withheld verification codes.

## Combined merge checks

Static typecheck and lint passed after conflict resolution. Private `/assets` routes and `/photon` share one HTTP router. The viewer retains its scene recovery/arrangement callbacks plus sanitized monitoring. Room selection retains revoked-membership fallback and dated version validation. Recording/contribution tools only show when the matching saved version is on screen. No provider/photo/browser tests ran and no spending occurred. Merge commits skip CI to respect the deferred testing phase; the workflow remains unchanged.

## Continue

Recover supported same-browser access, finish only useful no-cost account configuration, and keep this handoff plus the build log updated. Do not claim integration completion, photo-to-room success or submission readiness while blockers remain. Static lint/type checks are allowed; deferred provider/photo tests require the next testing phase. Historical checks in `hackathon.md` must not be reported as new runs.

## Earlier sponsor setup attempt (superseded by the configured resources below)

No new sponsor accounts, keys, billing resources or provider usage tests were created. Connected-tool discovery found no suitable sponsor provisioning tool. Bundled Browser recovery remains unavailable in this chat; do not use an alternate browser, profile, shell-driven browser control or hidden session data. Convex development synchronization succeeded and regenerated API declarations. Keep remaining AssemblyAI/Photon/Composio/Sentry account setup marked pending.

## Bounded browser recovery / review checklist

See [BROWSER-RECOVERY.md](BROWSER-RECOVERY.md). Installation paths exist and plugin is enabled; no verified reconnect procedure for the closed transport was found. Use one documented UI availability check, then the official support route if it still fails. Do not repeat restart/new-chat advice as a guaranteed repair. [SUBMISSION-CHECKLIST.md](SUBMISSION-CHECKLIST.md) maps organizer requirements to source evidence and missing acceptance checks; detailed score weights are not established.

## Manual account setup and Photon compatibility

Owner now requests step-by-step setup instructions, followed by environment assembly for private sharing. See FREE-ACCOUNT-SETUP.md. A private app export is now generated as ignored .env.teammate. The previously identified Photon protocol mismatch is resolved by an additive v2 receiver; the destination and gate remain disabled pending the agreed verification phase. Composio Drive defaults include full Drive access; use a narrowed read-only config rather than approving defaults.

## Latest authorized setup — account resources and private export

AssemblyAI key supplied by the owner was stored in ignored `.env.local` and Convex development. Sentry handoff succeeded, installed/authenticated the Sentry CLI, and created the Next.js `afterimage` project under its existing organization; DSN is local. No test event or expanded telemetry was sent.

Owner approved Photon device sign-in, and a Free Afterimage project was created. Messaging subscription reported `messaging_free`, shared mode, 25 available assignment slots. Owner then said to continue after a concrete disabled-webhook proposal: one `afterimage-memory-inbox` destination was created, API date 2026-07-01, event message.received, URL ending /photon, status disabled. Secret stored through Photon's official store-secret script directly into ignored env, then transferred only to Convex dev. The additive v2 handler is deployed; legacy uses explicit spectrum-v0. No line/number/assignment/API key was created, no message was sent. Channel assignment remains person-run when messaging is authorized.

Composio consumer key worked for direct MCP initialization/tools/list. It was rejected with HTTP 401 by SDK auth-config management, so it is isolated in ignored `.env.composio-connect` instead of app COMPOSIO_API_KEY. Product project key/auth config remain missing. Never substitute the personal consumer key into the multi-user app. `scripts/composio-connect.mjs` performs read-only MCP connection inspection.

New private `.env.teammate` is generated by `scripts/export-team-env.mjs` from only app template variables; it excludes consumer MCP auth, Photon OAuth sessions and Sentry CLI tokens. See TEAMMATE-SETUP.md for separate GitHub, Convex and room permissions. The owner asked for invite instructions, not for invitations to be sent. Keep gates false and no photo tests.

## Latest integration checkpoint

Composio developer sign-in succeeded. Its supported user-key SDK authentication, fixed organization/project scope and read-only Google Drive auth config are now configured on Convex. Next.js calls authenticated Convex cloud actions; no project API key is required in this mode. Earlier missing-project-key notes are superseded. AssemblyAI, Photon and Sentry app gates are enabled; the Photon destination remains disabled pending sender setup and live verification. Google Drive consent is still needed. The full private export is `.env.team.full`, generated with `node scripts/export-team-env.mjs --full --replace`; it includes provider/developer/consumer API keys as explicitly requested, but excludes browser sessions and consumed handoff codes. Desktop bundle: Afterimage-Team-Setup.zip. Other unconfigured sponsors are not claimed working.

## PR consolidation

Combined #11 memory evidence/corrections with #12/#13 Photon and account setup. Kept the Standard Webhooks package rather than a second handwritten verifier; direct text validation and whitespace-tolerant pairing are retained. Typecheck, lint and 162 unit tests passed, with one live-provider test skipped. No spending or photo tests. Refresh the private Desktop teammate bundle after merge; never commit its keys.

## Photon and Composio approval checkpoint

Read-only Photon checks confirm the active messaging_free plan, shared iMessage mode, 25 assignment capacity, zero assignments and the existing disabled message.received destination. No messages, line purchases or assignments were created. The owner has been asked for explicit activation approval; do not infer an answer from elapsed time.

Composio auth config is enabled with drive.metadata.readonly and userinfo.email scopes. The earlier user-bound connected-account record is EXPIRED. A fresh approval link is saved only in ignored .env.workos-setup-context. The owner must complete Google consent. Backend connection status now filters by signed-in user, this auth config and ACTIVE status, so expired/pending records do not appear connected. Connections UI shows active approval state and clearly labels metadata-only access; photo import is still absent.

The supplied Mastra organization ID is in ignored .env.mastra-setup-context (mode 600). Local Mastra needs no hosted token. No Mastra resources or deployments were created. Static typecheck/lint and four mocked cloud tests passed; no provider execution or photo tests ran. The Convex cloud action was synchronized to the existing development deployment.

## Latest owner decision — optional channels deferred

Owner approved enabling only the existing afterimage-memory-inbox webhook. PATCH status=enabled succeeded; GET confirmed enabled, message.received only, API date 2026-07-01 and the unchanged Convex /photon URL. No messages, sender assignments or purchases ran. Owner says messaging is not needed yet and Drive does not need access, so do not keep asking for these approvals or treat them as core upload blockers. Composio is configured but unlinked. Sender setup and live messaging remain deferred. Mastra stays local; organization ID retained privately. No spending or photo tests.

## Current phase — local photo tests authorized

Owner explicitly lifted the photo-test pause and requested local photo-to-room verification and fixes, with no spending. AGENTS.md and roadmap now reflect that instruction. Used the existing Desktop ETH3D Office set without uploading it. Fixed missing dependencies, verified-download CA roots, learned-matcher memory bounds/coordinate rescaling, coverage reporting, Brush's working directory and a real viewer stale-frame readiness bug. Both actual point/SPZ outputs now render the office rather than reporting success on the old lounge frame. See RECONSTRUCTION-VALIDATION.md for exact evidence and limits. Photo checks remain a Mastra/Convex advisory workflow; actual reconstruction is still a local command, not a hosted/browser job. Optional Drive consent and Photon sender setup remain deferred. No paid APIs or provider acceptance tests ran.

## 2026-12-31 — Guided local reconstruction flow

Added /build-room, linked from scene tools, the capture guide and approved Mastra photo reviews. It provides shell-quoted commands for literal absolute photo/output paths, quick/detail training presets, and a bounded local report.json reader. It shows partial/weak coverage, training time-limit details and photos excluded from reconstruction. A failed zero-photo result is not presented as a usable scene. Paths/reports stay in browser memory; nothing launches automatically or uploads to a provider. Reconstruction still runs locally in Terminal; this is not a hosted generation endpoint.

New targeted checks: three command/report unit tests and two production-browser guide checks, including malformed reports, phone-width layout and no upload requests. Static typecheck/lint pass. The existing development server compiled the new route and returned HTTP 200 without restarting or changing browser sessions. The independent Photon inbox readiness merge (#14) is preserved in the synced main branch and synchronized to Convex development. Twelve combined Photon/guide unit tests passed after syncing. The report reader also accepted the actual Desktop reconstruction report (18/26 placed, partial, last complete checkpoint at step 2800).
