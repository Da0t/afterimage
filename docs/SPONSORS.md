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
