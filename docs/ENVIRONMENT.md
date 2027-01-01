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
| Convex runtime | `PHOTON_SIGNING_SECRET`, `PHOTON_PROJECT_ID`, `PHOTON_WEBHOOK_PROTOCOL`, `PHOTON_WEBHOOK_ID`, `PHOTON_FREE_ACCESS_CONFIRMED` | v2 Standard Webhooks secret, expected project and explicit protocol; webhook ID is setup metadata in v2 and expected legacy header ID only in spectrum-v0 |
| Convex runtime | `COMPOSIO_API_KEY` OR `COMPOSIO_USER_API_KEY` with `COMPOSIO_ORG_ID`/`COMPOSIO_PROJECT_ID`; `COMPOSIO_AUTH_CONFIG_ID`, `COMPOSIO_FREE_ACCESS_CONFIRMED`, `AFTERIMAGE_APP_ORIGIN` | Authenticated metadata-only cloud connection; fixed-scope user-key mode is configured. Next.js forwards the signed-in caller token. |
| Next.js server and Convex runtime | `SENTRY_DSN`, `SENTRY_FREE_ACCESS_CONFIRMED` | Optional sanitized monitoring. Convex needs its own copy to report failed transcriptions |
| Next.js server | `MASTRA_TELEMETRY_DISABLED` | The app sets this to `1` itself, so Mastra sends no usage data |

Set a free-access flag to literal `true` only after confirming a no-spend account/allowance. Leave it unset otherwise. A flag is not a provider-side spending limit. Never prefix secret keys with `NEXT_PUBLIC_`.

The Photon webhook URL is the deployment's HTTP actions URL ending in `/photon`, generally `https://<deployment>.convex.site/photon`, **not** its `.convex.cloud` API URL. Get the exact URL from the deployment dashboard. WorkOS/Convex auth configuration is also required; a set of environment names alone does not establish a valid login integration.

## Checking search against Supermemory

`pnpm check:search` sends a few invented memories to Supermemory, asks questions, corrects and deletes some, and then removes everything it sent. It reads `SUPERMEMORY_API_KEY` and `SUPERMEMORY_FREE_ACCESS_CONFIRMED` from `.env.local`, and does not use Convex or any real memories. The normal tests never call Supermemory. It also prints how close every invented memory is to six questions, three of which none of them answers. Use that table to set the limits in `convex/lib/question.ts`.

To run it without an account, start [Supermemory's free local server](https://supermemory.ai/docs/self-hosting/quickstart) and set `SUPERMEMORY_URL=http://localhost:6767` and that server's own key in the shell. The check then uses lower limits, made for a small open embedding model such as all-MiniLM-L6-v2.

## Private teammate export and setup-only credentials

`node scripts/export-team-env.mjs` generates ignored `.env.teammate` with mode 600 from the public template and current local values, without printing secrets. Share it privately and copy it to `.env.local` in the teammate checkout. Missing variables remain blank and provider gates stay as configured. See [TEAMMATE-SETUP.md](TEAMMATE-SETUP.md).

`.env.composio-connect` is personal developer MCP authentication, not the app SDK key. `.env.photon-setup-auth` and `.env.photon-setup-context` hold private setup authorization/context. They are ignored and excluded from the app export, as are Sentry CLI login state and handoff codes.

## Planned and local-only settings

R2 variables from older templates are unused and no R2 account is needed for the current build. Atlas, Daytona and Hedra keys are not required. Do not delete any existing local credentials merely because a template changes.

The standalone Python pipeline does not load `.env.local`. Set `AFTERIMAGE_CACHE` and `AFTERIMAGE_BRUSH` in the shell if overriding its cache or Brush binary. Its default cache is `~/.cache/afterimage`; see [script instructions](../scripts/README.md).

`/connections` reports presence/status, never secret values. Browser connection failures are unrelated to a missing application `.env.local`; see [handoff](HANDOFF.md).

## Latest integration checkpoint

Composio developer sign-in succeeded. Its supported user-key SDK authentication, fixed organization/project scope and read-only Google Drive auth config are now configured on Convex. Next.js calls authenticated Convex cloud actions; no project API key is required in this mode. Earlier missing-project-key notes are superseded. AssemblyAI, Photon and Sentry app gates are enabled; the Photon destination remains disabled pending sender setup and live verification. Google Drive consent is still needed. The full private export is `.env.team.full`, generated with `node scripts/export-team-env.mjs --full --replace`; it includes provider/developer/consumer API keys as explicitly requested, but excludes browser sessions and consumed handoff codes. Desktop bundle: Afterimage-Team-Setup.zip. Other unconfigured sponsors are not claimed working.

## Local compute

`AFTERIMAGE_LOCAL_RECONSTRUCTION=true` enables the installed local builder in development only. It cannot enable production/hosted execution. The development server binds to loopback. `AFTERIMAGE_BUILD_ROOT` is an optional development/test override for private job storage outside the repository; normally the default user cache is used. Provider credentials are not passed to workers.

## Live deployment

The live app is https://afterimage-memories.vercel.app (Vercel project `afterimage`, free Hobby plan) backed by the Convex production deployment `graceful-leopard-581`. WorkOS reuses the existing free development environment; `authKit.prod` in `convex.json` registers the live callback, homepage and CORS origin on each production push.

- Convex production variables: `WORKOS_CLIENT_ID`, `WORKOS_API_KEY`, `AFTERIMAGE_APP_ORIGIN`, plus the AssemblyAI, Supermemory, Composio (user-key mode) and Sentry values copied from development, and Photon values for the live-app webhook `afterimage-live` (its own signing secret, kept in ignored `.env.photon-live`).
- Vercel production variables: `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CONVEX_SITE_URL`, `WORKOS_CLIENT_ID`, `WORKOS_API_KEY`, `WORKOS_COOKIE_PASSWORD` (its own value, not the local one), `WORKOS_REDIRECT_URI`, `NEXT_PUBLIC_WORKOS_REDIRECT_URI`, `SENTRY_DSN`, `ASSEMBLYAI_API_KEY`, and the status values the connections page reads (`SUPERMEMORY_API_KEY`, `COMPOSIO_AUTH_CONFIG_ID`, `PHOTON_SIGNING_SECRET`, `PHOTON_PROJECT_ID`, each `*_FREE_ACCESS_CONFIRMED`). Never set `AFTERIMAGE_LOCAL_RECONSTRUCTION` there.
- Deploy backend then frontend: `npx convex deploy -y`, then `vercel deploy --prod --yes`.
- `.vercelignore` must keep excluding `.env*`, `.venv-reconstruction` and `test-photos`: the Vercel CLI uploads the folder and does not read `.gitignore`.

