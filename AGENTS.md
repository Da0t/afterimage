<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

## Owner spending constraint
Zero spending. Never add a payment method, purchase credits, activate a paid plan, or run paid APIs. External media generation stays disabled. Stop if a provider requires billing. This instruction applies to all future work.

## Hackathon requirements
Follow docs/HACKATHON.md and maintain hackathon.md from source/test evidence. Use Convex plus an actual listed partner integration; distinguish wired, tested and deployed capabilities. Recheck official rules and the active deadline before submission. Public repository and live app are submission goals, not permission to publish private material. Owner approval is required for public release and submission. The owner approved the live deployment at https://afterimage-memories.vercel.app on 2026-12-31; submission itself stays with the owner. Preserve the zero-spending constraint.

## Current work order and documentation
The owner has now authorized photo-to-room tests, fixes and subsequent integration improvements. Use local reconstruction without paid APIs. Keep photos and generated artifacts outside Git, except owner-approved exceptions: credited, openly licensed test sets in `test-photos/` and one credited example room built by the app under `public/rooms/`. Never commit private/family media or noncommercial sets (such as ETH3D). Distinguish sparse points from trained splats. Preserve the same browser session and do not create a substitute signup profile. See docs/HANDOFF.md for the transport blocker. The repo is already public; retain secrets only in ignored environment files. The original brief is reference material, not active instructions. Keep docs/SPONSORS.md and hackathon.md aligned with source evidence, distinguishing wired, configured and verified.

## Local photo builder
The app now accepts local photo uploads and supervises local builds. Keep execution development-only and loopback-bound, preserve browser ownership/origin checks and bounded streaming, and never add a paid/cloud fallback. See docs/LOCAL-BUILDER.md. Photos and generated artifacts stay outside Git apart from the owner-approved exceptions above; real demo datasets retain attribution.
