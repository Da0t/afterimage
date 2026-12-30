# Active handoff

## Latest owner instructions

Finish sponsor integrations/free accounts first, then tests, then improvements. **No spending and no photo/reconstruction tests yet.** Use the existing signed-in browser, with Gmail authorized for provider verification. Do not substitute a new browser/profile. Never print secrets or copy them to Git. Earlier core-first/lifted-pause notes were superseded by the owner's later instructions.

## Checkout and architecture

Repository: `/Users/datnguyen/Desktop/PROJECTS/afterimage`. Branch: `main`. PRs #6 (viewer), #5 (private dated scenes), #4 (sharing) and #7 (sponsor wiring/docs) are consolidated here in that dependency order. The former integration snapshot is preserved by the local tag `archive/integration-wip-snapshot`; it is not an active branch. Fetch before future work and preserve other contributors' changes.

Preserve `src/scene/`, `src/components/room/` and `src/components/memories/`. Never restore old monolithic viewer/memories files over this architecture. Voice/contributions are mounted through `room/integrations.tsx` inside SceneTools. Tables explicitly marked Planned remain provisional, but sharing/scenes/timeline folders now contain real implementations. Built-in lounge is a credited research scan, not app-generated geometry.

## Current status

Convex/WorkOS dev configured; owner-session save/reload not verified. Mastra local advisory route wired. Supermemory Free account/key configured locally and on Convex dev, with opt-in indexing/search/cleanup wiring; no live search verification. Voice/AssemblyAI, Photon text intake, Composio OAuth/discovery and Sentry sanitized hooks are wired but need free accounts/credentials and provider verification. See [SPONSORS.md](SPONSORS.md) and [FREE-ACCOUNT-SETUP.md](FREE-ACCOUNT-SETUP.md).

The repository is public. No live frontend URL is recorded. Existing `.env.local` is ignored, owner-only readable/writable; see [ENVIRONMENT.md](ENVIRONMENT.md). Documentation audit did not print its values. Keep the brief unchanged as original reference. The merged scene storage and invitation schema/functions still need deployment synchronization before live use; no backend deployment was performed during cleanup.

## Browser blocker

`node_repl/js` crashed initially; a helper was stopped and subsequent requests return `Transport closed`, including reset. App restart did not recover this chat's transport. No supported reconnect tool is exposed here. Do not repeatedly kill processes or create alternate signup sessions.

The original chat workspace `/Users/datnguyen/Documents/ChatGPT/New project` returned EPERM to the bundled Node runtime, while the Desktop checkout is accessible. This is a possible cause, not proof of the sole cause. A reasonable next recovery attempt is a fresh chat attached directly to the Desktop checkout, preserving the existing browser and discovering its supported tools there. Do not promise this will restore connectivity. Gmail authorization does not bypass withheld verification codes.

## Combined merge checks

Static typecheck and lint passed after conflict resolution. Private `/assets` routes and `/photon` share one HTTP router. The viewer retains its scene recovery/arrangement callbacks plus sanitized monitoring. Room selection retains revoked-membership fallback and dated version validation. Recording/contribution tools only show when the matching saved version is on screen. No provider/photo/browser tests ran and no spending occurred. Merge commits skip CI to respect the deferred testing phase; the workflow remains unchanged.

## Continue

Recover supported same-browser access, finish only useful no-cost account configuration, and keep this handoff plus the build log updated. Do not claim integration completion, photo-to-room success or submission readiness while blockers remain. Static lint/type checks are allowed; deferred provider/photo tests require the next testing phase. Historical checks in `hackathon.md` must not be reported as new runs.
