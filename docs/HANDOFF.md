# Active handoff

## Latest owner instructions

Finish sponsor integrations/free accounts first, then tests, then improvements. **No spending and no photo/reconstruction tests yet.** Use the existing signed-in browser, with Gmail authorized for provider verification. Do not substitute a new browser/profile. Never print secrets or copy them to Git. Earlier core-first/lifted-pause notes were superseded by the owner's later instructions.

## Checkout and architecture

Repository: `/Users/datnguyen/Desktop/PROJECTS/afterimage`. Branch: `main`. PRs #6 (viewer), #5 (private dated scenes), #4 (sharing) and #7 (sponsor wiring/docs) are consolidated here in that dependency order. The former integration snapshot is preserved by the local tag `archive/integration-wip-snapshot`; it is not an active branch. Fetch before future work and preserve other contributors' changes.

Preserve `src/scene/`, `src/components/room/` and `src/components/memories/`. Never restore old monolithic viewer/memories files over this architecture. Voice/contributions are mounted through `room/integrations.tsx` inside SceneTools. Tables explicitly marked Planned remain provisional, but sharing/scenes/timeline folders now contain real implementations. Built-in lounge is a credited research scan, not app-generated geometry.

## Current status

Convex/WorkOS dev configured; owner-session save/reload not verified. Mastra local advisory route wired. Supermemory Free account/key configured locally and on Convex dev, with opt-in indexing/search/cleanup wiring; no live search verification. Voice/AssemblyAI, Photon text intake, Composio OAuth/discovery and Sentry sanitized hooks are wired but need free accounts/credentials and provider verification. See [SPONSORS.md](SPONSORS.md) and [FREE-ACCOUNT-SETUP.md](FREE-ACCOUNT-SETUP.md).

The repository is public. No live frontend URL is recorded. Existing `.env.local` is ignored, owner-only readable/writable; see [ENVIRONMENT.md](ENVIRONMENT.md). Documentation audit did not print its values. Keep the brief unchanged as original reference. The merged development schema/functions were synchronized successfully in the subsequent sponsor setup turn with `pnpm exec convex dev --once --typecheck enable --tail-logs disable`. AuthKit homepage remains `http://localhost:3000`. This was configuration/deployment only; live workflow verification is still pending.

## Browser blocker

`node_repl/js` crashed initially; a helper was stopped and subsequent requests return `Transport closed`, including reset. App restart did not recover this chat's transport. No supported reconnect tool is exposed here. Do not repeatedly kill processes or create alternate signup sessions.

Earlier, the original chat workspace `/Users/datnguyen/Documents/ChatGPT/New project` returned EPERM to the bundled Node runtime. A new direct runtime check on 2026-12-30 confirms both that folder and the Desktop checkout are now accessible. Do not repeat folder permission changes as a diagnosed fix. Browser execution, supported reset and the final runtime bootstrap still return `Transport closed` before running code. A reasonable remaining recovery attempt is a fresh chat attached directly to the Desktop checkout, preserving the existing browser and discovering its supported tools there. This is unverified recovery, not a guaranteed fix. Gmail is connected; the latest Sentry confirmation found in mail was sent at 05:43 UTC on December 30 with a two-hour lifetime and is expired. Request a fresh link only when signup UI control works. Gmail authorization does not bypass withheld verification codes.

## Combined merge checks

Static typecheck and lint passed after conflict resolution. Private `/assets` routes and `/photon` share one HTTP router. The viewer retains its scene recovery/arrangement callbacks plus sanitized monitoring. Room selection retains revoked-membership fallback and dated version validation. Recording/contribution tools only show when the matching saved version is on screen. No provider/photo/browser tests ran and no spending occurred. Merge commits skip CI to respect the deferred testing phase; the workflow remains unchanged.

## Continue

Recover supported same-browser access, finish only useful no-cost account configuration, and keep this handoff plus the build log updated. Do not claim integration completion, photo-to-room success or submission readiness while blockers remain. Static lint/type checks are allowed; deferred provider/photo tests require the next testing phase. Historical checks in `hackathon.md` must not be reported as new runs.

## Latest sponsor setup attempt

No new sponsor accounts, keys, billing resources or provider usage tests were created. Connected-tool discovery found no suitable sponsor provisioning tool. Bundled Browser recovery remains unavailable in this chat; do not use an alternate browser, profile, shell-driven browser control or hidden session data. Convex development synchronization succeeded and regenerated API declarations. Keep remaining AssemblyAI/Photon/Composio/Sentry account setup marked pending.

## Bounded browser recovery / review checklist

See [BROWSER-RECOVERY.md](BROWSER-RECOVERY.md). Installation paths exist and plugin is enabled; no verified reconnect procedure for the closed transport was found. Use one documented UI availability check, then the official support route if it still fails. Do not repeat restart/new-chat advice as a guaranteed repair. [SUBMISSION-CHECKLIST.md](SUBMISSION-CHECKLIST.md) maps organizer requirements to source evidence and missing acceptance checks; detailed score weights are not established.

## Manual account setup and Photon compatibility

Owner now requests step-by-step setup instructions, followed by environment assembly for private sharing. See FREE-ACCOUNT-SETUP.md. No new env file or secrets export has been created. Current primary docs show Photon Free points to v2 beta, while our handler expects legacy Spectrum. Do not enable a beta webhook or mark Photon ready until the adapter matches its protocol. Composio Drive defaults include full Drive access; use a narrowed read-only config rather than approving defaults.
