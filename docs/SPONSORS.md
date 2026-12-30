# Sponsor setup

## Spending constraint
The owner requires zero spending. No payment methods, purchases, paid plans, credits or paid API calls are authorized. External generation is disabled. Stop at any billing requirement.

## Configured
- Convex cloud development project: https://dashboard.convex.dev/t/dat-nguyen-af1f4/afterimage
- Convex-managed WorkOS development environment: callback `/auth/callback`, sign-in `/sign-in`, session proxy and client token bridge.
- Credentials were provisioned into ignored `.env.local`; do not copy them to documentation or Git.
- Workspace creation and reads require identity; reads also require current membership.
- Mastra capture-review workflow runs locally with no model or provider calls. It returns review guidance, not actual image coverage analysis. Convex remains the future owner of durable generation jobs.

## Not yet verified
Interactive WorkOS sign-in, live authenticated Convex browser queries, shared sessions and sign-out UX. Test these before using private material.

## Deferred
AssemblyAI, Supermemory, Photon and Sentry are not configured. Atlas and R2 are not sponsors and are not connected. No media has been uploaded and no generation has run.

## References
https://docs.convex.dev/auth/authkit/add-to-app
https://github.com/workos/authkit-nextjs
https://mastra.ai/docs/workflows/overview

## Verification update
Hosted WorkOS sign-in is browser-verified; completing email sign-in still needs the owner. Fixed the SDK's `NEXT_PUBLIC_WORKOS_REDIRECT_URI` setting. Convex memory operations are deployed to development with membership and role enforcement; five automated tests pass. No paid integrations or private media were used.

## Integration phase update (before testing)

Owner requested integration first, testing second, improvements third. No new provider calls have been made.

- Convex / WorkOS: development configuration exists; authenticated browser save/reload still unverified.
- Mastra: local advisory workflow exists.
- AssemblyAI: server adapter for approved audio submission and transcript polling added. Missing free account/key, durable job wiring and audio UI. Not active.
- Supermemory: workspace-namespaced indexing/search adapter added. Missing free account/key, deletion synchronization and authorized result mapping. Not exposed or active.
- Composio: server-side user-filtered connection discovery adapter added. Missing free account/key and user OAuth/import flow. Not active.
- Photon: raw-body signature verifier added from current Spectrum docs. Missing project/signing secret, paired sender records, replay deduplication and inbox handler. No webhook is exposed.
- Sentry: opt-in sanitized server event adapter added. Missing free project/DSN and event hooks. No default instrumentation, private content or URLs are sent.
- Daytona: SDK installed; sandbox execution remains blocked pending confirmed non-billable allowance. Package presence is not a working integration.
- Hedra: no verified no-cost API allowance; blocked, no generation adapter or calls.
- Revyl / Entire: not configured. These are development tools, not user-facing app capabilities. Entire capture must exclude credentials and private conversation content before enabling.

Adapters alone do not count as shipped app features. No new sponsor belongs in the verified partner list yet. Free-access environment flags default off and do not prove an allowance exists; an owner must configure a real free account without billing before enabling them.

## Local room reconstruction integration

`scripts/reconstruct_room.py` implements a CPU-only COLMAP pipeline from source JPG/PNG photos through feature extraction, matching and sparse reconstruction into `room.room.json`. The viewer has a validated local point-scene import path. The Python environment is installed and ignored by Git. Neither the reconstruction nor the new import path has been run or tested yet, following the requested integration-first sequence. It produces measured sparse points, not trained Gaussian splats or invented missing surfaces.
