# Build log archive

Long-form notes moved out of the root `hackathon.md` on 2027-01-01 when it was reformatted to the Build Break log format. Kept unchanged below as historical record.

### Current state — 2026-12-30 documentation audit

Reconciled README, setup, sponsor status, roadmap, handoff and hackathon requirements against source and organizer references. Public repository verified through GitHub; homepage empty and no live app URL recorded. Kept the original brief as reference. Documented lounge attribution, distinct sample-photo restrictions, environment runtime placement and unresolved acceptance checks. Removed unused Daytona SDK from the active dependencies; no Daytona product use is claimed. Updated stale Connections labels to describe current wiring.

Zero spending. No provider calls, account changes, photo/reconstruction jobs or browser tests during this audit. Static verification: `pnpm typecheck` and `pnpm lint` passed after the dependency removal and status-copy changes. Offline frozen-lockfile validation and local documentation links also passed. This audit commit skips CI to preserve the deferred testing phase; the workflow remains unchanged. Existing secret file remains ignored and its values were not printed. Latest owner order remains integrations first, then tests, then improvements. Browser transport and missing free accounts remain blockers. See `docs/HACKATHON.md` for submission gaps; this prototype is not yet submission-ready.

### 2026-12-30 — Consolidate open pull requests

Merged PRs #6, #5, #4 and #7 in dependency order into local main before publishing the combined result. Resolved overlapping room context, memory permissions, generated API declarations, HTTP routes, viewer monitoring and documentation. Kept private asset delivery alongside Photon intake, preserved dated scene selection and membership-loss fallback, and scoped recording/contribution tools to the scene on screen.

Private stored scenes, dated selection, framing/leveling/picking, single-use invitations and membership controls now have merged source implementations. Prior PR CI was successful for #4/#5/#6; that historical evidence does not verify this combined tree. Current combined static typecheck and lint passed. Provider/photo/reconstruction/browser tests remain deferred; no backend deployment or paid calls occurred. Cleanup preserves original snapshot work in a local archive tag and removes only merged feature branches. CI is skipped for the merge batch to preserve the test pause.

### 2026-12-30 — Development integration synchronization

Synchronized the consolidated schema/functions to the existing Convex development project with type checking and code generation enabled. Private scene, invitation and sponsor wiring are now deployed to that development backend. AuthKit homepage was configured as localhost. Generated API declarations changed only in ordering. Deployment success is not live workflow verification.

Browser execution, supported reset and bootstrap still fail with a closed transport. Both workspace folders are now accessible to the bundled runtime, so the earlier permission failure is not a current diagnosis. Gmail remains connected; Sentry verification mail found is expired. No new sponsor accounts/keys or paid resources were created. No provider/photo/reconstruction/browser tests ran. Remaining account provisioning is blocked on usable same-browser control. Static typecheck and lint were rerun after regeneration; see handoff for recovery context.

### 2026-12-30 — Review requirements and bounded browser escalation

Added `docs/SUBMISSION-CHECKLIST.md` mapping organizer requirements to evidence and unresolved acceptance checks, with source links. Confirmed the organizer describes repo/live-app review by judges and agents; no detailed public scoring weights were found. Normalized build-log header values to the organizer format and named the transcription model identifier from source, without claiming a model call was verified.

Added `docs/BROWSER-RECOVERY.md` with one documented UI availability check, an explicit stop condition and the official support route/report. Plugin/helper presence is confirmed; the closed transport has no verified repair in the sources checked. No provider signups, keys, paid resources, photo jobs or functional tests occurred. Documentation links and diff formatting are checked separately.

### 2026-12-30 — Manual free account guide and compatibility correction

Replaced the account setup guide with current source-linked steps for AssemblyAI, Sentry, Composio and Photon, plus runtime placement and later private environment assembly. No new credential file/export was created. Primary Photon docs/pricing reveal a v2 free-platform versus legacy Spectrum handler mismatch; Photon stays disabled pending adapter alignment. Composio's default full-Drive scope is not approved; the guide narrows discovery permissions and keeps selected-file import explicitly pending.

No new accounts, keys, billing changes, provider calls or photo tests occurred. This is setup documentation and a compatibility finding, not integration completion or live verification.

### 2026-12-30 — Sponsor credentials, v2 webhook setup and teammate handoff

Stored the owner-provided AssemblyAI key locally/on Convex development. Authorized Sentry handoff installed/authenticated its CLI, created the Next.js project and saved its DSN. Photon sign-in was approved by the owner; created a Free project, checked its free messaging subscription, and created the specifically proposed disabled message.received webhook after the owner instructed continuation. Its one-time secret went directly through the official storage script into ignored env and then Convex dev; no secret values were printed or committed.

Added and deployed a v2 Standard Webhooks receiver for API date 2026-07-01, with expected project/header-ID checks, human iMessage text filtering and existing transaction-based deduplication/review. Preserved legacy Spectrum under an explicit protocol setting. Composio consumer MCP initialization/tool listing succeeded; its consumer credential does not authorize the app's project SDK, so it remains isolated as developer tooling and app project credentials are still pending.

Added a private environment export script and teammate setup instructions separating repository, backend and room access. Static typecheck, lint, script syntax, documentation links, ignored-file permissions, exact current-credential checks on changed files, and Convex dev synchronization passed. The private environment snapshot reports only the two Composio product fields unset. No transcription, indexing, telemetry events, message sends, media/reconstruction tests, line assignments, purchases or billing changes occurred. Usage gates and the Photon destination remain disabled; no end-to-end provider behavior is claimed.

### Historical archive

The following entries describe their own dates and commits. Old Implemented/Remaining/Next sections are historical, not current instructions or current verification. Earlier references to a synthetic scene, private repo, adapter-only sponsors or a lifted photo-test pause have been superseded above. No new photo tests are authorized by an old entry.

### Log — 2026-12-29

Commits `9de1dc2` through `6c80137` created the project, viewer and sponsor foundation. Four tests, lint, typecheck and build pass. Browser sign-in and real SPZ rendering remain unverified. No spending or private media uploads occurred.

### Earlier implementation notes


### Implemented
- Next.js App Router, strict TypeScript, Tailwind and pnpm lockfile.
- Client-only Three.js viewer with a built-in Gaussian splat room, orbit, bounded keyboard movement, reset and focus on any surface.
- Spark local SPZ loader with loading/error status, validation and scene replacement cleanup.
- Initial Convex schema; no deployment or private data operations.

### Verification
- `pnpm test`: 2 passing tests for file validation and coordinate bounds.
- `pnpm typecheck`: passed.
- `pnpm lint`: passed after correcting the WebGL failure-state callback.
- `pnpm build`: passed.
- Browser rendering, local SPZ decoding and touch controls remain unverified.

### Remaining
Convex deployment, memberships, WorkOS identity, protected R2 storage, Atlas adapter and feasibility, anchors, collaboration, two eras and optional partners. No provider calls have run. No media or secrets have been committed. Hackathon rules remain unverified.

Next step: browser verification, then authorized local SPZ feasibility before generation integration.

### Sponsor foundation update
- Provisioned Convex cloud dev project and Convex-managed WorkOS dev environment.
- Added AuthKit proxy, callback, sign-in route and Convex client token bridge.
- Added authenticated workspace creation and membership-protected reads.
- Mastra capture-review workflow executes locally without any provider calls.
- 4 tests pass, including workspace identity, outsider and revoked-member checks.
- Live unauthenticated `workspaces:create` call rejected as expected.
- Production build passes; lint and typecheck pass.
- Interactive sign-in and multi-browser collaboration remain unverified.
- Zero spending required by owner. No purchases, payment methods, credits or paid API calls authorized.
- Credentials are stored only in ignored `.env.local`.

### 2026-12-29 — Memory persistence and sign-in check

Added private text memories scoped to a room version, with attributed recollections, approximate dates and saved camera viewpoints. The list subscribes to Convex changes and selecting a note restores its view. A room is created idempotently; local SPZ saving stays disabled until assets have stable identities.

Fixed AuthKit's redirect environment name. Browser verification reaches hosted WorkOS sign-in, renders the room canvas and unsigned memory panel, and exercises reset without JavaScript errors. A resize check initially reported overflow; a fresh mobile viewport check found no elements outside the viewport. Full email sign-in, authenticated UI saving and a second live browser remain unverified.

Five tests pass, including persisted viewpoint retrieval, outsider/anonymous denial, cross-room version denial, viewer write denial and revoked access. Lint, typecheck and production build pass. Development backend schema/functions synchronized. Zero payments, paid API calls or media uploads.

### 2026-12-29 — Interface typography cleanup

Unified interface typography, button sizes, form fields and spacing. Replaced decorative separators and promotional copy with short labels. Collapsed scene import and navigation help to leave more of the room visible. The room renderer was preserved.

Browser checks confirm the file chooser opens and the mobile layout has no horizontal overflow. Desktop screenshot reviewed. Lint, typecheck and production build pass. No paid services used.

### 2026-12-29 — Memory editing and practical scope

Added visible clickable markers, matching list selection, text/date filtering, correction history with concurrent-edit protection, permanent deletion with confirmation, access-error recovery, and return from a local scene to the synthetic study. Added a room capture guide. Six tests pass; lint, typecheck and production build pass. Browser baseline renders without errors and mobile has no horizontal overflow.

The owner has no room photos yet. Revised ROADMAP.md to prioritize authenticated browser verification and one real authorized scene before more sponsor integrations. The owner's signed-in browser session remains unavailable to automation; save/reload is backend-tested but not confirmed in that session. Markers and authenticated correction UI need browser verification. No paid calls, purchases, private-media uploads or public release occurred.

### 2026-12-29 — Local reference photographs

Added up to three local JPG/PNG reference previews with file limits and clear action. References are explicitly separate from room geometry. Downloaded 26 ETH3D office photos to the owner's Desktop with source, attribution and NC-SA license notice, outside the repository. Under the owner's three-photo debugging authorization, browser checks confirmed three images decode and clear. No uploads or reconstruction calls occurred. Six tests, lint, typecheck and production build pass.

### 2026-12-29 — Integration phase before testing

Following the owner's requested order (integrate, then test, then improve), added an untested CPU-only COLMAP photo reconstruction script and validated-format point-scene import code. Local Python dependencies are installed outside Git. No photo reconstruction has been run and no output quality is claimed.

Added server-only adapters for AssemblyAI transcription submission/polling, workspace-namespaced Supermemory operations, Composio connection discovery, Photon Spectrum signature verification, and sanitized opt-in Sentry events. Missing provider accounts/credentials and application lifecycle wiring are documented in docs/SPONSORS.md. Daytona is package-only; Hedra, Revyl and Entire remain blocked/not configured. These do not expand the verified partner stack. No functional tests or provider calls ran in this phase. No spending, purchases, paid plans or private uploads occurred.

Static TypeScript integration check passes after aligning the adapters with installed SDK types. No reconstruction, provider calls or functional tests were run in this phase.

### 2026-12-30 — Integration setup and account provisioning

Added an authenticated Connections setup screen, authenticated Mastra capture-review form/route, sanitized opt-in Sentry reporting hook and room-authorized Composio discovery route. Credentials never leave server configuration. Supermemory's Afterimage Free workspace and local API key are configured; no memory indexing/search calls ran. Sentry remains pending verification/project creation and AssemblyAI signup returned an authorization error. No other new sponsor is claimed as verified.

The owner now requires the same signed-in browser and integration work before further tests. The browser-control runtime crashes at startup, so account automation in that browser is blocked. This is recorded as a tool blocker, not a permission request. Static TypeScript checks pass; integration-phase functional tests remain deferred.

For an accurate record: before the owner restated the integration-first order, the CPU photo run registered 26 images and exported 1,476 sparse points; browser import succeeded. That test was out of the requested order. Further reconstruction testing has stopped. No paid APIs, billing setup, purchases or media uploads occurred.

### 2026-12-30 — Supermemory application wiring and browser recovery

Wired opt-in room search to Supermemory through authenticated Convex actions, including a durable index queue, updates/deletions and revision-checked source mapping. Free credentials are configured; opt-in remains off. Static TypeScript compilation passes. No provider calls, functional tests or photo tests ran in this phase.

The same-browser runtime fails before executing code. Bundled Node itself works; the failed helper was stopped and its transport did not reconnect. Saved integration work before an app restart recovery attempt. No new paid services or billing were activated. Sentry verification and the remaining free account setups are still incomplete.

### 2026-12-30 — Interface rebuilt around a real room scan

Replaced the dotted study with a splat scene of a lounge, made with the scripts in scripts/room-scan from a public recording by Zhou and Koltun (SIGGRAPH 2013), which may be used for any purpose with attribution. The app credits them on screen. The scan was not made by this app's photo reconstruction. Signed-out visitors get five invented, labeled example memories. Picking one moves the view there and dims the rest. Search by meaning moved into the find panel; its opt-in and disclosure are unchanged. Backend code did not change.

Browser tests cover the example memories, finding, local files, reference photos, a room that fails to load and missing WebGL. Writing, correcting, deleting and searching were checked against stand-in data only. The signed-in flow with the real backend, a real Supermemory search, and speed on real graphics hardware and phones remain unverified.

### 2026-12-30 — Synced main before continuing integrations

Pulled the 14-commit update through d181ff2, preserving the unfinished local batch separately. Adapted voice, Photon text intake, Composio OAuth and Sentry hooks to the current room interface and data model. Kept the real-room scene and its new navigation intact. Extended planned contribution fields compatibly and reused shared membership/version checks.

TypeScript and lint pass. No photo tests or live provider tests ran. No spending. Missing free account setup still blocks AssemblyAI, Photon, Composio and Sentry; Gmail search found Sentry verification messages but no API keys. Existing-browser control is still unavailable. These integrations are wired, not verified.

### 2026-12-30 — Authorized local photo reconstruction and viewer fixes

The owner authorized photo-to-room tests after sponsor setup, retaining zero spending. Tested the existing 26-photo ETH3D Office kit locally, outside Git and without media uploads. The SIFT fallback registered 20 photos/847 measured points; fixed certificate roots then enabled ALIKED/LightGlue + SIFT. A memory-bounded corrected run retained 18 consistent photos/2,459 measured points and trained 3,087 splats at 1000 steps in 383.8 seconds total. A subsequent six-minute higher-resolution training pass reused those estimated cameras and retained 6,038 splats at its last complete 2800-step export; it did not finish the 7000-step target. Results remain partial and blurry, not a complete historical room.

Visual inspection caught a viewer bug: SPZ decoding could report success while the previous lounge frame was still visible. Success now waits for the new scene to render and splat sorting to settle. Actual point/SPZ imports and the broader desktop viewer checks passed (13 browser tests); app unit tests passed (163, one live-provider check skipped), Python reconstruction checks passed (28), and static checks passed. Added opt-in real-file checks and coordinate/coverage regressions. Full inputs and derived scenes remain private on the Desktop; dataset prize-event publication permission has not been established. No paid API calls, billing changes or cloud media uploads occurred. See docs/RECONSTRUCTION-VALIDATION.md.

### 2026-12-31 — Make the reconstruction path usable in the app

Added a build guide linked directly from scene tools and approved photo checks. It generates literal, shell-quoted paths for the local command, explains short/detail training limits, and reads bounded report.json files locally to show placed photos, coverage, missing views and incomplete training. It distinguishes failed reconstruction from a sparse fallback and explains that previewing and saving are separate actions. No hosted model, new sponsor account, provider call or upload was added. Three focused command/report unit tests and two desktop/phone-width browser checks pass with static validation; the running dev route returns HTTP 200. Actual generation remains a local command.

### 2026-12-31 — Live app

Deployed the frontend to Vercel Hobby at https://afterimage-memories.vercel.app and the Convex schema/functions to the production deployment `graceful-leopard-581`. WorkOS sign-in reuses the existing free development environment, with the live callback added through the `authKit.prod` block in `convex.json`. The live site carries only Convex and WorkOS settings; optional provider keys stay off, and photo-to-room building stays disabled on the hosted site by design. Added `.vercelignore` so local secret files and the reconstruction environment are never uploaded.

Checked in a headless browser: the room renders on desktop and phone widths without console or network errors, `/build-room` explains that building runs locally, and Sign in reaches the AuthKit page with the live callback. A real signed-in save/reload on the live site has not been verified yet. Also fixed unstyled file pickers on pages opened directly (the picker styles only loaded with the room view) and stated the 8 to 100 photo limit on the build page. Typecheck, lint and 175 unit tests pass. Zero spending.

## Sponsor notes moved from SPONSORS.md (2027-01-02)

These were the running setup notes before the sponsor document was rewritten. They describe the development deployment at the time and are kept as history, not current status.

### Current Photon setup

The v2 receiver now uses `standardwebhooks`, date `2026-07-01`, matching event/header IDs, project checks, human sender/text-only iMessage validation and the existing transactional deduplication/review flow. Legacy Spectrum is available only with explicit `PHOTON_WEBHOOK_PROTOCOL=spectrum-v0`; v2 is the default. A Free project and one `message.received` destination were created. The owner explicitly approved activation and its enabled status was read back from Photon. Its secret is stored in ignored local configuration and Convex development. No line was assigned, no message was sent, and live receipt is not verified. Incoming payloads never choose a workspace; approved pairing remains required.

### Consumer MCP versus product SDK

The supplied Composio consumer credential works with `https://connect.composio.dev/mcp` through the `x-consumer-api-key` header. Read-only MCP initialization/tool listing succeeded. `scripts/composio-connect.mjs` reproduces that connection inspection without executing app tools. This is developer tooling, not Afterimage's multi-user cloud-photo integration. Its key is kept in `.env.composio-connect` and included only in the explicitly requested full private teammate export. The app uses supported developer user-key authentication with fixed organization/project headers and a read-only auth config. No project API key is required in this mode; do not place the consumer key into `COMPOSIO_API_KEY`.

### Current blocker

The existing browser's `node_repl` transport is closed; account automation is unavailable in this chat. Existing authorization to use Gmail remains valid, but connected mail does not by itself restore browser control or guarantee access to authentication codes. Preserve the same browser session. Sentry CLI and Photon approval/API setup worked independently of browser control. Finish remaining app credentials first, then obtain clearance for the deferred verification phase.

### Latest integration checkpoint

Composio developer sign-in succeeded. Its supported user-key SDK authentication, fixed organization/project scope and read-only Google Drive auth config are now configured on Convex. Next.js calls authenticated Convex cloud actions; no project API key is required in this mode. Earlier missing-project-key notes are superseded. AssemblyAI, Photon and Sentry app gates are enabled; the Photon destination is now enabled following explicit owner approval; sender setup and live verification are deferred. Google Drive consent is still needed. The full private export is `.env.team.full`, generated with `node scripts/export-team-env.mjs --full --replace`; it includes provider/developer/consumer API keys as explicitly requested, but excludes browser sessions and consumed handoff codes. Desktop bundle: Afterimage-Team-Setup.zip. Other unconfigured sponsors are not claimed working.

### Merge verification

PRs #11–#13 are consolidated on the sponsor branch. Photon keeps one Standard Webhooks library verifier, explicit legacy selection, matching signed event IDs, project validation and direct-human-text filtering. Memory provenance and correction fields from #11 are preserved. Typecheck, lint and 162 unit tests pass; one live-provider test is skipped. No photo, browser, message, transcription or live search tests ran. Mastra executes the local capture-review workflow without a model key; a hosted Mastra URL is needed only if the owner wants to replace local execution with their hosted service.

### Owner decision after approval review

Owner explicitly approved enabling the existing Photon webhook; PATCH status=enabled succeeded and GET confirmed its project, URL, API date and message.received-only selection. No assignment or message was created. Owner does not need messaging yet, so sender setup is deferred. Owner also declined Google Drive access for now; no Google consent was performed and Composio is configured but unlinked. Both are optional to direct upload and saving room memories. No further account approvals are required for the current direct-upload flow.

