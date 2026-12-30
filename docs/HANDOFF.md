# Active handoff

Owner priority, set 2026-12-29: build the core product first, then the remaining sponsor integrations. This replaces the earlier order of integrations first, and lifts its pause on photo and reconstruction tests. Zero spending. Use the existing in-app browser; do not open substitute signup sessions. Gmail access is authorized for provider verification.

## Ready
Convex/WorkOS dev setup. Mastra authenticated capture-review route. Connections setup screen. Supermemory Free account/key configured in ignored local env and Convex dev; semantic-search opt-in, index queue and note lifecycle wiring added. No index/search calls have run. Invited members can open a shared room, a failed search job no longer stops the queue, and tracking rows are removed with the indexed copy; all three are tested in a simulated backend only.

Lint, type checks, unit tests, the build and signed-out browser tests run on GitHub for every pull request.

Stored scenes and the timeline: a room keeps dated scenes and their photos privately, and people switch between them on the line of years. Tested on the simulated backend only. To check live: run `pnpm convex:dev` once to send the new functions, then keep a scene, reload, and confirm that a second account outside the room gets a 404 for its file.

## Blockers
Browser tool `node_repl/js` crashed before executing a trivial command. Bundled app Node works directly. The isolated node_repl helper was stopped; subsequent calls report Transport closed. App restart recovery is pending. Bundled browser/computer-use skill directories are empty; diagnostic docs exist. Do not work around this by controlling a different browser.

Sentry: signup submitted; Gmail verification link retrieved, first expired and fresh email requested. Account/project/DSN not confirmed. AssemblyAI email signup returned authorization error. Photon, Composio, Daytona, Hedra, Revyl/Entire not live. See SPONSORS.md for status; installed SDKs are not verified integrations.

## Next
After app restart, check browser runtime using its supported tool, restore current-browser access, then confirm sign-in and saving. Sharing is built but only tested in a simulated backend. Run `pnpm convex:dev` once, invite a second account, and confirm that both browsers see each other's memories without a refresh and that a removed member loses access. Account provisioning for the remaining sponsors comes after the core product. Do not print credentials or copy them to Git.
