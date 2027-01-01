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

To check it later: set `SENTRY_DSN` and `SENTRY_FREE_ACCESS_CONFIRMED=true` for the running app. Under **Photo to room**, **Open a scene file**, choose a text file renamed to `broken.spz`. One issue named `viewer.failed` with the tag `reason: scene-file` should arrive. Reports contain only the words listed in `convex/lib/failures.ts`. Failed transcriptions are reported from Convex, so they need both variables there too.

## 3. Composio: configured, user consent pending

The existing fixed-scope developer user-key SDK authentication is configured on Convex. The managed Google Drive auth config is enabled with only `drive.metadata.readonly` and `userinfo.email`. No new project key or auth config is needed. The earlier connection record is expired; it is not a working Google connection.

Open Afterimage at `http://localhost:3000/connections` while signed in to your room. Choose **Connect Google Drive**, use your own Google account and approve only file metadata read access and account email. Stop if write/delete permissions or billing are requested. After consent, return to Connections; it now checks only ACTIVE accounts for this app's auth config. A link issued during setup is user-bound and may expire; the app can issue a fresh one.

This finishes account linking only. Selected-file photo import is not implemented, and metadata-only access cannot download photographs. No photo requests or tests are part of this setup.

### If Google custom OAuth credentials are required

Use the [official Drive setup instructions](https://docs.composio.dev/toolkits/googledrive). In an unbilled Google Cloud project, enable the Drive API, configure Google Auth Platform branding/audience and add your account as a test user. Under Data Access, configure the same restricted read-only metadata scope and required email identity scope. Create a Web application OAuth client and use the exact redirect URI displayed by Composio (`https://backend.composio.dev/api/v1/auth-apps/add` in the current guide). Put its client ID/secret only in Composio's **Your Own Credentials** form, not in Afterimage browser code. If Google asks to attach billing, stop.

A testing app's authorization may expire after seven days. Public restricted-scope access may require Google verification; that is a later release requirement, not something this free setup bypasses.

## 4. Photon: configured and enabled; sender setup deferred

The account has an `Afterimage` project whose messaging subscription reports `messaging_free` and shared iMessage mode. The new v2 receiver is deployed with `standardwebhooks`, API date `2026-07-01`, expected project checks and text-only review intake. The old Spectrum path remains available only through an explicit protocol choice.

One destination named `afterimage-memory-inbox` was created at `https://harmless-peacock-116.convex.site/photon`, subscribed to `message.received`, initially with status **disabled**, then enabled after explicit owner approval. Its one-time signing secret and IDs are stored privately and on Convex dev. No message was sent and no shared-line assignment, API key, purchase or paid resource was created. Live receipt is not verified.

Before future messaging, the person must add their own sender assignment in the project's iMessage dashboard and choose when to enable the destination. Neither a saved webhook nor account setup proves the contribution flow works. The app free-access gate and Photon destination are now enabled. The owner deferred messaging and sender assignment, so no messages will be tested in this phase. [Photon setup skill](https://photon.codes/.well-known/agent-skills/photon/SKILL.md) requires person-run sign-in approval and explicit approval for webhook creation.

## Where values will go later

| Account | Value to retain privately | Runtime when assembled |
| --- | --- | --- |
| AssemblyAI | `ASSEMBLYAI_API_KEY` | Convex development environment |
| Sentry | `SENTRY_DSN` | Next.js `.env.local`, and the Convex development environment for failed transcriptions |
| Composio | Existing fixed-scope user-key credentials and read-only auth config | Convex runtime; included in the explicitly requested private full-key export |
| Photon | Project ID, webhook ID and signing secret already stored privately | Convex dev: PHOTON_PROJECT_ID, PHOTON_WEBHOOK_ID, PHOTON_SIGNING_SECRET, PHOTON_WEBHOOK_PROTOCOL=v2 |

Do not enable the free-access flags just because a key exists. A flag is an app gate, not a provider billing cap. See [runtime placement](ENVIRONMENT.md).

## Environment file and review roadmap

After the remaining app credentials are supplied, assemble credentials into the existing ignored local configuration without overwriting WorkOS/Convex settings. Prepare a separate secret-free `.env.example` for public sharing. Any populated environment file intended for a collaborator must be transferred privately and must not be attached to the public repository or public PR.

The [submission/review checklist](SUBMISSION-CHECKLIST.md) maps organizer requirements to source evidence and outstanding gates. Setup comes first; verification, permitted photo-to-room testing and deployment approval remain later phases.

## Current account evidence

AssemblyAI, Sentry, Photon and Composio credentials are configured, with app free-access gates enabled. Live provider workflows remain unverified. Photon Free shared mode and its destination were rechecked through API calls. The owner explicitly approved activation, which succeeded and was confirmed by GET; sender assignment is deferred. Composio's previous connection is expired; the owner deferred Google Drive access, so the issued consent link was not approved. No photo tests, messages or purchases ran.

Mastra remains an in-process workflow with no hosted model. The owner's supplied organization ID is recorded in ignored `.env.mastra-setup-context`; it is not an API token and does not require changing the local workflow. Hosted access would require separate authentication, and no hosted resources were provisioned.

No signup credentials or secret values belong in public documentation. Do not recreate configured resources.
