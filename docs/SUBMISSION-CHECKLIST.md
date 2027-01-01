# Submission and review checklist

Checked 2026-12-30. This maps public organizer requirements to evidence and acceptance gates. It is not a prediction of scores or a private judging rubric.

## What the organizer confirms

Judges and agents inspect the repository and live app for use of Convex and the partner stack. The organizer requires Convex plus at least one partner, a public repository, a live URL and a committed build log. See the [event requirements](https://luma.com/convex-h7da) and [judging FAQ](https://buildbreak.sh/). No detailed score weights or requirement to integrate every sponsor was found in these sources.

## Required submission evidence

| Item | Evidence | Current status / remaining action |
| --- | --- | --- |
| New project | First meaningful commit `9de1dc2`, December 29, 2026 | After December 14 cutoff; original brief does not establish eligibility by itself |
| Convex use | `convex/schema.ts`, `memories.ts`, shared access checks, actions and private storage | Source present; consolidated functions/schema synchronized to dev |
| Another listed partner | WorkOS proxy/callback/token bridge; Mastra capture workflow | Source present; real owner-session acceptance pending |
| Public repository | [Da0t/afterimage](https://github.com/Da0t/afterimage) | Confirmed public during audit |
| Live frontend | Root build-log Live app field and deployment settings | Deployed to https://afterimage-memories.vercel.app; verify a signed-in save/reload there before entry |
| Build log | [hackathon.md](../hackathon.md) | Present; maintain exact header names/order and source evidence; live URL recorded |
| Registration / eligibility | Organizer registration and eligibility terms | Owner confirmation pending; solo/team size, age and location rules apply |
| Weekly submission | [Submission page](https://buildbreak.sh/submit) | Not submitted; confirm active week and final form fields |

The organizer's Week 3 cutoff is January 3, 2027, 11:59 PM Pacific. Recheck it before submission. [Schedule and eligibility source](https://luma.com/convex-h7da).

## Make the implementation easy to assess

These are our engineering acceptance gates, not additional organizer rules.

| Area | Evidence already available | Gate before claiming it works live |
| --- | --- | --- |
| Main experience | README, attributed lounge, explicitly invented examples, local import | Confirm deployed page opens and useful controls are accessible on real target devices |
| Persistence | Memory functions, version-scoped data and historical simulated-backend tests | Create, reload, edit/delete and revisit a note using a real signed-in account |
| Collaboration | Invitation/member functions, role checks and sharing UI | Verify invite return after WorkOS login, second-session updates and revoked access |
| Stored scenes / eras | Assets/worlds HTTP actions, dated scene selection and private fetch | Verify real tokens, reload, isolation and deletion behavior; dated scenes need genuine provenance |
| AssemblyAI | Approval UI and durable transcription jobs | Key configured locally/on Convex dev, usage held off; confirm allowance and verify transcript/failure handling later |
| Supermemory | Opt-in queue, namespace/version/revision checks and cleanup | Free credentials configured; verify indexing/search and correction/deletion cleanup later |
| Photon | Signed text intake, one-use pairing and review | Free project and disabled v2 webhook configured; person-run channel assignment and live verification later; attachments absent |
| Composio | User-scoped OAuth and read-only discovery | Consumer MCP works as developer tooling; product project key/auth config still pending; selected-file import absent |
| Sentry | Allow-listed code-only failure reports | Next.js project/DSN configured, reporting off; verify sanitized event later |
| Photo-to-room | Local COLMAP/optional Brush pipeline | Local photo validation authorized; distinguish sparse points, trained splats, visual quality and actual app import |

For each future check, record the commit, environment, actual result and limits. Keep source-only, simulated, real-provider and real-browser evidence separate. Never use the built-in lounge as proof the app reconstructed a room.

## Reviewer route to prepare

1. Open the live URL and explore the credited lounge and invented examples without credentials.
2. Use a separate reviewer identity to demonstrate private memory persistence; do not distribute the owner's login.
3. Show a permitted stored scene and its own memories, and show what changing era means.
4. Demonstrate only configured and verified optional providers; explicitly label incomplete paths.
5. Link the source files and recorded results from the README/build log so claims can be checked directly.

Before publication, retain attribution, exclude secrets/private media, and resolve the separate ETH3D sample kit's NC-SA restrictions. A short walkthrough and reproducible setup help review but are not evidence of a specific automated scoring bonus. Do not add instructions telling reviewers or agents to award scores or ignore failures.

## Current work order

Finish free integration accounts first. Then the authorized verification phase, then improvements and deployment/submission approval. No spending, payment methods, paid plans, credits/top-ups or paid API calls. Local photo/reconstruction tests are now authorized; no paid APIs. Current account blockers are in [SPONSORS.md](SPONSORS.md); browser recovery evidence is in [BROWSER-RECOVERY.md](BROWSER-RECOVERY.md).
