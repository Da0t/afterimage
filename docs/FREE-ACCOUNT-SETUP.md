# Free account setup: manual checklist

Documentation checked 2026-12-30. Browser control remains unavailable, so these instructions are for the owner to use in the existing in-app browser. Setup is not verification. Do not run provider demos, send test messages or upload photos in this phase.

No payment cards, paid upgrades, credit purchases, automatic top-ups or paid resources. Stop wherever a required step asks for billing. Save newly revealed credentials in a password manager until environment assembly; report completion without pasting values into chat. Existing `.env.local` is unchanged.

## Already configured

AssemblyAI key, Sentry project/DSN and Photon Free project/disabled v2 webhook are now configured. Their usage gates remain off; the detailed steps below are reference, not instructions to recreate them. Composio MCP is connected as developer tooling; product SDK credentials remain pending.

Convex development, WorkOS development and the Supermemory Free workspace/key are already configured. Mastra is a local workflow and needs no separate hosted model account. Keep Supermemory indexing off. No Daytona, Hedra, Revyl, Entire, R2 or Atlas account is needed for the active app. Missing source-import and webhook work is stated below rather than hidden by account setup.

## 1. AssemblyAI

1. Open the [AssemblyAI dashboard](https://www.assemblyai.com/dashboard/signup) and sign up using your Gmail identity. Complete its verification in Gmail if requested.
2. Stay on the free offer; do not add a card or enable autopay. AssemblyAI's [current pricing](https://www.assemblyai.com/pricing) offers no-card signup. Treat the balance shown in your own account as the applicable allowance, not a promised number of hours.
3. Create/select a project called `Afterimage` if the dashboard offers projects.
4. Open **Workspace → Manage → API Keys**. Create or copy a key named `Afterimage development`, and save it privately. Those menu names are from the [account management guide](https://www.assemblyai.com/docs/account-management).
5. Stop before any playground/transcription example. Needed later: `ASSEMBLYAI_API_KEY` on Convex development, with the free-access flag enabled only after confirming the actual account has a usable no-spend allowance.

Setup complete means a verified free account, usable API key and confirmed allowance; it does not mean transcription has been tested.

## 2. Sentry

1. Open [Sentry](https://sentry.io/) and resume the existing signup. Request a fresh confirmation email; the previously found links are expired. If the account exists, use sign-in rather than making another organization unnecessarily.
2. Keep the **Developer** free plan. Sentry says new accounts may begin a free trial that falls back to Developer if no paid plan is chosen. Do not select a paid plan or add billing. [Pricing](https://sentry.io/pricing/).
3. Create/select organization `Afterimage` and project `afterimage`, platform **Next.js**. A suffix is fine if the name is unavailable.
4. Open the project's **Settings → Client Keys (DSN)** and save its DSN. [Project/DSN guide](https://docs.sentry.io/organization/getting-started/).
5. Skip the setup wizard's code-install commands, GitHub access, replay, profiling, source-map tokens and sample errors. The app already has a limited code-only reporting integration. We need `SENTRY_DSN`, not an organization auth token.

Setup complete means the verified account, free organization/organization/project and DSN exist. No error event has been sent.

To check it later: set `SENTRY_DSN` and `SENTRY_FREE_ACCESS_CONFIRMED=true` for the running app. Under **Open a scene**, choose a text file renamed to `broken.spz`. One issue named `viewer.failed` with the tag `reason: scene-file` should arrive. Reports contain only the words listed in `convex/lib/failures.ts`. Failed transcriptions are reported from Convex, so they need both variables there too.

## 3. Composio

1. Open the [Composio dashboard](https://platform.composio.dev/) and sign up with Gmail. Choose **Hobby / $0**, without billing; this is listed on [current platform pricing](https://composio.dev/pricing/platform).
2. Create/select project `Afterimage`. Under **Settings → Project Settings → API Keys**, save the project key as `COMPOSIO_API_KEY`. Do not use an organization-wide key. [Authentication reference](https://docs.composio.dev/reference/v3/authentication).
3. Open **Auth Configs → Create → Google Drive**, name it `Afterimage read-only`, and choose OAuth 2.0. Inspect the scopes before saving. The default Drive config requests full Drive access; do not approve that default for this app. [Drive toolkit and scopes](https://docs.composio.dev/toolkits/googledrive).
4. For the currently implemented connection/discovery flow, request only `https://www.googleapis.com/auth/drive.metadata.readonly` and identity email if required. Metadata-only access cannot download photographs. If managed auth cannot narrow scopes, use the custom configuration steps below or leave this step pending; do not substitute full Drive access.
5. Save its `ac_...` identifier as `COMPOSIO_AUTH_CONFIG_ID`. Leave actual account linking to the app's user-scoped flow after environment configuration. A manually connected dashboard identity is not proof the app user is connected.

Selected-file import is not implemented. Future downloads will need a separately reviewed permission and ingestion flow; merely creating an auth config does not enable that feature.

### If Google custom OAuth credentials are required

Use the [official Drive setup instructions](https://docs.composio.dev/toolkits/googledrive). In an unbilled Google Cloud project, enable the Drive API, configure Google Auth Platform branding/audience and add your account as a test user. Under Data Access, configure the same restricted read-only metadata scope and required email identity scope. Create a Web application OAuth client and use the exact redirect URI displayed by Composio (`https://backend.composio.dev/api/v1/auth-apps/add` in the current guide). Put its client ID/secret only in Composio's **Your Own Credentials** form, not in Afterimage browser code. If Google asks to attach billing, stop.

A testing app's authorization may expire after seven days. Public restricted-scope access may require Google verification; that is a later release requirement, not something this free setup bypasses.

## 4. Photon: configured, held disabled

The account has an `Afterimage` project whose messaging subscription reports `messaging_free` and shared iMessage mode. The new v2 receiver is deployed with `standardwebhooks`, API date `2026-07-01`, expected project checks and text-only review intake. The old Spectrum path remains available only through an explicit protocol choice.

One destination named `afterimage-memory-inbox` was created at `https://harmless-peacock-116.convex.site/photon`, subscribed to `message.received`, with status **disabled**. Its one-time signing secret and IDs are stored privately and on Convex dev. No message was sent and no shared-line assignment, API key, purchase or paid resource was created. Live receipt is not verified.

Before future messaging, the person must add their own sender assignment in the project's iMessage dashboard and choose when to enable the destination. Neither a saved webhook nor account setup proves the contribution flow works. Keep `PHOTON_FREE_ACCESS_CONFIRMED=false` until the agreed verification phase. [Photon setup skill](https://photon.codes/.well-known/agent-skills/photon/SKILL.md) requires person-run sign-in approval and explicit approval for webhook creation.

## Where values will go later

| Account | Value to retain privately | Runtime when assembled |
| --- | --- | --- |
| AssemblyAI | `ASSEMBLYAI_API_KEY` | Convex development environment |
| Sentry | `SENTRY_DSN` | Next.js `.env.local`, and the Convex development environment for failed transcriptions |
| Composio | `COMPOSIO_API_KEY`, `COMPOSIO_AUTH_CONFIG_ID` | Next.js `.env.local` |
| Photon | Project ID, webhook ID and signing secret already stored privately | Convex dev: PHOTON_PROJECT_ID, PHOTON_WEBHOOK_ID, PHOTON_SIGNING_SECRET, PHOTON_WEBHOOK_PROTOCOL=v2 |

Do not enable the free-access flags just because a key exists. A flag is an app gate, not a provider billing cap. See [runtime placement](ENVIRONMENT.md).

## Environment file and review roadmap

After the remaining app credentials are supplied, assemble credentials into the existing ignored local configuration without overwriting WorkOS/Convex settings. Prepare a separate secret-free `.env.example` for public sharing. Any populated environment file intended for a collaborator must be transferred privately and must not be attached to the public repository or public PR.

The [submission/review checklist](SUBMISSION-CHECKLIST.md) maps organizer requirements to source evidence and outstanding gates. Setup comes first; verification, permitted photo-to-room testing and deployment approval remain later phases.

## Current account evidence

AssemblyAI key is stored locally and on Convex development; transcription remains off. Sentry's authorized handoff installed/authenticated its CLI and created a Next.js `afterimage` project; DSN is local and reporting remains off. The supplied Composio **consumer** key authenticated its MCP endpoint and listed tools, but the SDK project-management API rejected it. It is now separate in ignored `.env.composio-connect`; the app's COMPOSIO_API_KEY and COMPOSIO_AUTH_CONFIG_ID remain blank. Obtain the project key under Settings → Project Settings → API Keys, rather than AI Clients' consumer key.

No signup credentials or secret values belong in public documentation. The remaining instructions above are reference for missing product setup; do not recreate configured resources.
