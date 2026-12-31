# Build roadmap

Use [SUBMISSION-CHECKLIST.md](SUBMISSION-CHECKLIST.md) for the requirement-to-evidence matrix and review acceptance gates. It distinguishes organizer rules from our engineering checks. Browser recovery has one bounded check and a support escalation in [BROWSER-RECOVERY.md](BROWSER-RECOVERY.md).

## Current order and constraints

The owner has authorized local photo-to-room verification and fixes, followed by improvements based on the results. Optional Drive consent and Photon messaging are deferred, not blockers for local reconstruction. Zero spending throughout. The built-in room is an attributed research scan, with invented example memories; it does not demonstrate this application's reconstruction.

## Integration phase

- Implemented: Convex private notes/viewpoints/access controls, WorkOS dev wiring, Mastra local capture guidance.
- Wired: voice approval/transcription jobs, Supermemory opt-in/search lifecycle, Photon text pairing/review, Composio OAuth/discovery and sanitized Sentry hooks.
- Configured: AssemblyAI key on local/Convex dev, Sentry Next.js project/DSN, Photon Free project with explicitly approved enabled v2 destination, and Composio fixed-scope SDK credentials/read-only auth config. App free-access gates are enabled; live workflow verification is separate.
- Deferred by owner: Google Drive consent and person-run Photon sender assignment/messaging. No additional Composio project key is required in the supported configured authentication mode. Browser account automation remains unavailable; CLI/OAuth setup routes worked independently. See [sponsor matrix](SPONSORS.md).
- Merged: scene framing/leveling/picking, private stored scenes with dated selection, single-use invitations, membership controls and room switching. Live deployment verification remains pending.
- Keep R2/Atlas, cloud sandboxing and paid generation out of the active pipeline. No package or schema-only table counts as an integration.

## Acceptance phase, authorized local reconstruction first

1. Verify the actual signed-in owner can create, reload, edit/delete a memory and restore its view. Confirm an unauthorized identity cannot read it.
2. Exercise each configured provider with explicit opt-in and confirmed no-spend allowance; check approval, retries, deletion and failure recovery. Do not confuse key presence with success.
3. Run permitted room photos through local reconstruction, then open the result. Record device, runtime, quality and failure cases. Overlapping photos can yield sparse geometry; unseen areas and historical details cannot be promised.
4. Verify the merged stable scene identities, private media lifecycle and notes on kept scenes. Browser-only reference photos currently do not reconstruct anything.
5. Verify the merged invite/revoke controls with real WorkOS sessions and confirm a second authorized session receives updates.
6. Verify merged scene/era switching with a second genuinely dated scene. Keep recollections and inference distinct from captured evidence.

## Submission phase

Resolve [readiness checks](HACKATHON.md), deploy within free allowances with owner approval and record the live URL. Retain attribution, disclose prototype limits, and obtain approval before submitting. Favor reliable spatial memory and a credible room creation path over unrelated sponsors.

## Product priorities after reconstruction validation

1. Make the local build/open path understandable and preserve measured coverage/failure reports; do not imply the photo-check form already starts reconstruction.
2. Prove the core memory loop: open a generated scene, save it privately, attach a recollection to a view, reload and invite one collaborator. Keep actual-session verification distinct from simulated tests.
3. Make existing integrations serve that loop: opt-in cross-scene Supermemory retrieval, consented voice transcription with original audio, Mastra capture review and sanitized failure reporting. Optional Drive and iMessage intake can wait until the owner needs them.
4. Prioritize a reliable demonstration and a permitted photo set over adding unrelated sponsor accounts. No paid resources or hosted model keys are required for local reconstruction.
