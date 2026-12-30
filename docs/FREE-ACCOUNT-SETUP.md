# Free account setup

No payment methods, purchases, upgrades or automatic top-ups are authorized. Integration code and static checks are distinct from live provider verification. Do not put credentials in chat, source code or Git. See [environment placement](ENVIRONMENT.md) and the [current sponsor matrix](SPONSORS.md). A free-access flag is a manual approval gate, not a billing cap.

| Provider | Current state | Runtime configuration needed | Setup |
| --- | --- | --- | --- |
| Convex / WorkOS | Development configured; merged functions/schema synchronized | Already present | No new account needed |
| Mastra | Local workflow wired | None | No paid model used |
| Supermemory | Afterimage Free workspace/key configured locally and on Convex dev | Already present; room opt-in stays off | No usage tests performed |
| AssemblyAI | App voice flow wired; signup returned authorization error | `ASSEMBLYAI_API_KEY`, `ASSEMBLYAI_FREE_ACCESS_CONFIRMED=true` on Convex dev | https://www.assemblyai.com/dashboard/signup |
| Photon | Text intake wired; project/agent/webhook not configured | `PHOTON_SIGNING_SECRET`, `PHOTON_WEBHOOK_ID`, `PHOTON_FREE_ACCESS_CONFIRMED=true` on Convex dev | https://app.photon.codes/ |
| Sentry | Failure reports wired and tested locally; account/project not confirmed | `SENTRY_DSN`, `SENTRY_FREE_ACCESS_CONFIRMED=true` in ignored local env and on Convex dev | https://sentry.io/signup/?plan=am3_f |
| Composio | User-scoped connection discovery and OAuth link wired; account not configured | `COMPOSIO_API_KEY`, `COMPOSIO_AUTH_CONFIG_ID`, `COMPOSIO_FREE_ACCESS_CONFIRMED=true` in ignored local env | https://platform.composio.dev/ |
| Daytona | Not needed for current local CPU reconstruction | None | No sandbox execution or credits needed |
| Hedra | Optional derivative animation deferred; no confirmed no-cost API allowance | None for current product | Do not enable generation |
| Revyl / Entire | Optional development tooling deferred | None for current build | Do not upload sessions or capture private conversation history |

## AssemblyAI

The app stores the original audio privately before any transcription approval. Free account configuration is required before the user can submit to AssemblyAI. Jobs retain provider operation IDs and poll without repeating submission. Unknown submission outcomes are blocked for review. The current recording limit is 4 MB; authenticated playback serves the private original through the app. Original and edited transcripts are distinct.

## Photon

Register the Convex development HTTP endpoint `/photon` in your own free Spectrum project. Confirm the plan and needed channel/agent are non-billable; do not activate paid numbers or resources. Store its signing secret and webhook ID on Convex dev. After setup, a room owner creates a single-use 10-minute code in Family contributions. A sender must send that code to the configured Photon destination to pair. No automatic outgoing messages are implemented. Text contributions enter review; photos/audio are not yet ingested. Incoming workspace IDs are never used for routing.

## Composio

Create a read-only photo-source auth configuration. The app obtains the user ID from verified WorkOS identity, creates a scoped connection link and redirects back to Connections. This connects a source only; it does not automatically import private media. Selected-file ingestion remains pending.

## Sentry

Use a free Developer project without adding billing. No replay, private media, transcripts, signed URLs, error payloads or identity details are included. The app only sends the pairs of words listed in `convex/lib/failures.ts`; no telemetry test has been sent.

To check it live: create a Next.js project on the free plan, copy its DSN, set both variables in `.env.local` and restart `pnpm dev`. Under Open a scene, choose a text file renamed to `broken.spz`. One issue named `viewer.failed` with the tag `reason: scene-file` should arrive. For transcription, set both variables on Convex dev with `npx convex env set`.

## Browser blocker

The same-browser tool still returns `Transport closed` after the app restart. A helper restart did not recover it. The available tool interface cannot reconnect the app-side transport. Do not substitute another browser. Gmail is connected and authorized for verification once a working browser connection is restored; authentication codes may still be withheld by the connector. No new OTP/link is needed until the signup session can be operated.

## Latest setup evidence — 2026-12-30

Convex development synchronization completed successfully; this did not exercise transcription, search, Photon intake, Composio or Sentry. Gmail search confirms existing Supermemory setup mail and expired Sentry verification mail. No new provider accounts/keys were created in this attempt. Browser execution and supported recovery still return `Transport closed`, even though both workspace folders are now accessible to the bundled runtime. See [handoff](HANDOFF.md) for the remaining recovery step.
