# Environment configuration

## Existing owner checkout

The existing secret file is `.env.local` at the repository root. On this machine its full path is `/Users/datnguyen/Desktop/PROJECTS/afterimage/.env.local`. It is ignored by Git and has mode `600` (owner read/write). Only `.env.example` is tracked. Do not commit, print, paste into a build log or duplicate the real file into a public download.

## New checkout

Copy `.env.example` to `.env.local`, restrict permissions with `chmod 600 .env.local`, then populate only the services being enabled. Next.js loads this file; changes usually require restarting `pnpm dev`. Convex functions run separately: configure their variables on the correct Convex development deployment. A key in the frontend's local environment does not automatically configure Convex runtime actions. Do not overwrite existing secrets or production variables.

| Runtime | Variables | Meaning |
| --- | --- | --- |
| Next.js/browser build | `NEXT_PUBLIC_CONVEX_URL` | Public Convex cloud URL; never a credential |
| Next.js/browser build | `NEXT_PUBLIC_CONVEX_SITE_URL` | Optional explicit HTTP actions origin for private files; falls back from the cloud URL to `.convex.site` |
| Convex CLI | `CONVEX_DEPLOYMENT` | Deployment selector; configure your own checkout |
| Next.js server | `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_COOKIE_PASSWORD` | AuthKit development configuration; keep key/cookie secret server-side |
| Convex runtime | `WORKOS_CLIENT_ID` | Same development client ID, used by `convex/auth.config.ts` to validate JWTs |
| Next.js auth | `WORKOS_REDIRECT_URI`, `NEXT_PUBLIC_WORKOS_REDIRECT_URI` | Matching callback URL, e.g. `http://localhost:3000/auth/callback`; public variable is used by AuthKit SDK, server variable by app readiness check |
| Convex runtime | `ASSEMBLYAI_API_KEY`, `ASSEMBLYAI_FREE_ACCESS_CONFIRMED` | Optional approved transcription |
| Convex runtime | `SUPERMEMORY_API_KEY`, `SUPERMEMORY_FREE_ACCESS_CONFIRMED` | Optional approved indexing/search |
| Convex runtime | `PHOTON_SIGNING_SECRET`, `PHOTON_PROJECT_ID`, `PHOTON_FREE_ACCESS_CONFIRMED` | Optional incoming iMessage texts: the webhook's `whsec_` signing secret and the `pho_prj_` project ID |
| Next.js server | `COMPOSIO_API_KEY`, `COMPOSIO_AUTH_CONFIG_ID`, `COMPOSIO_FREE_ACCESS_CONFIRMED` | Optional user-scoped read-only source connection |
| Next.js server and Convex runtime | `SENTRY_DSN`, `SENTRY_FREE_ACCESS_CONFIRMED` | Optional sanitized monitoring. Convex needs its own copy to report failed transcriptions |
| Next.js server | `MASTRA_TELEMETRY_DISABLED` | The app sets this to `1` itself, so Mastra sends no usage data |

Set a free-access flag to literal `true` only after confirming a no-spend account/allowance. Leave it unset otherwise. A flag is not a provider-side spending limit. Never prefix secret keys with `NEXT_PUBLIC_`.

The Photon webhook URL is the deployment's HTTP actions URL ending in `/photon`, generally `https://<deployment>.convex.site/photon`, **not** its `.convex.cloud` API URL. Get the exact URL from the deployment dashboard. WorkOS/Convex auth configuration is also required; a set of environment names alone does not establish a valid login integration.

## Checking search against Supermemory

`pnpm check:search` sends a few invented memories to Supermemory, asks questions, corrects and deletes some, and then removes everything it sent. It reads `SUPERMEMORY_API_KEY` and `SUPERMEMORY_FREE_ACCESS_CONFIRMED` from `.env.local`, and does not use Convex or any real memories. The normal tests never call Supermemory.

To run it without an account, start [Supermemory's free local server](https://supermemory.ai/docs/self-hosting/quickstart) and set `SUPERMEMORY_URL=http://localhost:6767` and that server's own key in the shell.

## Planned and local-only settings

R2 variables from older templates are unused and no R2 account is needed for the current build. Atlas, Daytona and Hedra keys are not required. Do not delete any existing local credentials merely because a template changes.

The standalone Python pipeline does not load `.env.local`. Set `AFTERIMAGE_CACHE` and `AFTERIMAGE_BRUSH` in the shell if overriding its cache or Brush binary. Its default cache is `~/.cache/afterimage`; see [script instructions](../scripts/README.md).

`/connections` reports presence/status, never secret values. Browser connection failures are unrelated to a missing application `.env.local`; see [handoff](HANDOFF.md).
