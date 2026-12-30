# Active handoff

Owner priority: finish sponsor integrations FIRST, then test, then improve. Zero spending. No more photo/reconstruction tests until integrations are finished. Use the existing in-app browser; do not open substitute signup sessions. Gmail access is authorized for provider verification.

## Ready
Convex/WorkOS dev setup. Mastra authenticated capture-review route. Connections setup screen. Supermemory Free account/key configured in ignored local env and Convex dev; semantic-search opt-in, index queue and note lifecycle wiring added. No index/search calls have run. Static TypeScript check passes.

## Blockers
Browser tool `node_repl/js` crashed before executing a trivial command. Bundled app Node works directly. The isolated node_repl helper was stopped; subsequent calls report Transport closed. App restart recovery is pending. Bundled browser/computer-use skill directories are empty; diagnostic docs exist. Do not work around this by controlling a different browser.

Sentry: signup submitted; Gmail verification link retrieved, first expired and fresh email requested. Account/project/DSN not confirmed. AssemblyAI email signup returned authorization error. Photon, Composio, Daytona, Hedra, Revyl/Entire not live. See SPONSORS.md for status; installed SDKs are not verified integrations.

## Next
After app restart, check browser runtime using its supported tool, restore current-browser access, then finish account provisioning via Gmail and provider setup. Do not run photo or provider tests until integration phase is complete. Do not print credentials or copy them to Git.
