# Full-key teammate handoff

The owner requested all current provider/application API keys. The private Desktop bundle contains `Afterimage.env`; copy it to `.env.local` in the cloned repo. It includes the Composio developer credential and consumer MCP key. Convex already holds the backend provider configuration, so frontend development requires no secret re-upload. The smaller `.env.teammate` export is an alternative frontend-only snapshot. Generate the full export with `node scripts/export-team-env.mjs --full --replace`. No invitations have been sent.

# Invite one teammate

There are separate permissions for code, backend administration and a private room. An environment file does not grant any of these by itself. No invitation has been sent on the owner's behalf.

## Code collaboration

Open [repository access settings](https://github.com/Da0t/afterimage/settings/access), choose **Collaborators → Add people**, enter your teammate's GitHub username or email and send the invitation. They accept it using their own GitHub account. Personal repositories support collaborators on GitHub Free; do not select a paid plan. [GitHub instructions](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/repository-access-and-collaboration/inviting-collaborators-to-a-personal-repository).

## Private development environment

From the owner's checkout, run `node scripts/export-team-env.mjs` (or `--replace` to refresh a previously generated snapshot). This creates ignored `.env.teammate` with owner-only read/write permissions and only variables from `.env.example`. It excludes personal consumer MCP credentials, CLI sessions, OAuth grants and handoff codes. It reports missing variable names without printing values.

Transfer that populated file privately to the trusted teammate. Keep `.env.example` as the public, secret-free template. The populated file can grant provider access, so limit its recipients; remove the transfer copy after they install it.

The teammate then runs:

```sh
git clone https://github.com/Da0t/afterimage.git
cd afterimage
# Save the privately received file as .env.local here.
chmod 600 .env.local
pnpm install --frozen-lockfile
pnpm dev
```

Use Node.js 22+ and the pinned pnpm version. Open `http://localhost:3000` and sign in with their own email. Keep port 3000 and the configured `/auth/callback` URL; a different origin needs a matching WorkOS callback configuration. Do not use the owner's login password.

The copied configuration points the frontend to the existing development backend. `pnpm dev` does not synchronize Convex source or copy provider secrets to Convex. Those backend variables have their own placement in [ENVIRONMENT.md](ENVIRONMENT.md). Do not import the whole frontend env file into Convex.

## Backend development access

If the teammate needs to change backend functions, open the [Convex dashboard](https://dashboard.convex.dev/), select the existing Afterimage team, then **Team Settings → Members** and invite them as a Developer. Stop if any upgrade, paid seat or billing method is required. [Convex team documentation](https://docs.convex.dev/dashboard/teams/teams).

They authenticate the Convex CLI with their own account. Before `pnpm convex:dev`, agree whether to use their personal development deployment or the existing shared backend; the CLI normally selects a developer's own deployment. A separate deployment needs its own environment/auth configuration and a matching frontend URL. Never share the owner's Convex CLI login or deployment-management credentials.

A WorkOS dashboard invitation is only needed if they will manage auth settings. Admins invite dashboard members from its Members page; use an appropriate non-admin role where possible and stop at a paid requirement. [WorkOS members guide](https://workos.com/docs/dashboard/members-and-roles). Do not invite them to a paid Sentry plan; the free Developer plan has one user and the app can use its configured DSN without granting them dashboard administration.

## Access to the same room

The owner's room stays private even when both frontends use the same backend. In Afterimage, open **People in [room name] → Invite someone**, choose **Can add memories**, and select **Make a link**. Send that one-use, seven-day link privately. The teammate opens it, signs in with their own email, chooses their display name and joins.

A `localhost:3000` link is accessible only on the computer opening it. Before a public frontend exists, it works for a remote teammate only if they have the matching local app running on port 3000 against the same backend. This room invitation is distinct from GitHub and Convex team invitations. No email is sent automatically by the app.

## Current limits

The environment snapshot is current configuration, not a statement that all sponsors work end to end. Consult [SPONSORS.md](SPONSORS.md) for missing setup and verification. Keep the zero-spending constraint, existing provider opt-ins and pause on photo tests. A two-person project matches the organizer's maximum team size; confirm registration and other eligibility separately.
