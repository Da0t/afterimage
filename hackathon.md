# Implementation evidence

## Implemented
- Next.js App Router, strict TypeScript, Tailwind and pnpm lockfile.
- Client-only Three.js viewer with synthetic architectural point study, orbit, bounded keyboard movement, reset and synthetic floor focus.
- Spark local SPZ loader with loading/error status, validation and scene replacement cleanup.
- Initial Convex schema; no deployment or private data operations.

## Verification
- `pnpm test`: 2 passing tests for file validation and coordinate bounds.
- `pnpm typecheck`: passed.
- `pnpm lint`: passed after correcting the WebGL failure-state callback.
- `pnpm build`: passed.
- Browser rendering, local SPZ decoding and touch controls remain unverified.

## Remaining
Convex deployment, memberships, WorkOS identity, protected R2 storage, Atlas adapter and feasibility, anchors, collaboration, two eras and optional partners. No provider calls have run. No media or secrets have been committed. Hackathon rules remain unverified.

Next step: browser verification, then authorized local SPZ feasibility before generation integration.

## Sponsor foundation update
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
