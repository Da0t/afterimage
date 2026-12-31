# Build roadmap

Use [SUBMISSION-CHECKLIST.md](SUBMISSION-CHECKLIST.md) for the requirement-to-evidence matrix and review acceptance gates. It distinguishes organizer rules from our engineering checks. Browser recovery has one bounded check and a support escalation in [BROWSER-RECOVERY.md](BROWSER-RECOVERY.md).

## Current order and constraints

Finish useful sponsor integrations and free account setup first. Then verify providers and photo-to-room behavior, then improve from evidence. The owner's latest instruction pauses photo/reconstruction tests. Zero spending throughout. The built-in room is an attributed research scan, with invented example memories; it does not demonstrate this application's reconstruction.

## Integration phase

- Implemented: Convex private notes/viewpoints/access controls, WorkOS dev wiring, Mastra local capture guidance.
- Wired: voice approval/transcription jobs, Supermemory opt-in/search lifecycle, Photon text pairing/review, Composio OAuth/discovery and sanitized Sentry hooks.
- Configured: AssemblyAI key on local/Convex dev, Sentry Next.js project/DSN, Photon Free project and disabled v2 destination; usage gates remain off. Composio consumer MCP connects as developer tooling.
- Pending: Composio product project API key/read-only auth config, actual free-allowance confirmation before usage, person-run Photon channel assignment when ready, and deferred live verification. Browser control remains unavailable; CLI/OAuth setup routes worked independently. See [sponsor matrix](SPONSORS.md).
- Merged: scene framing/leveling/picking, private stored scenes with dated selection, single-use invitations, membership controls and room switching. Live deployment verification remains pending.
- Keep R2/Atlas, cloud sandboxing and paid generation out of the active pipeline. No package or schema-only table counts as an integration.

## Acceptance phase, after integrations and clearance to test

1. Verify the actual signed-in owner can create, reload, edit/delete a memory and restore its view. Confirm an unauthorized identity cannot read it.
2. Exercise each configured provider with explicit opt-in and confirmed no-spend allowance; check approval, retries, deletion and failure recovery. Do not confuse key presence with success.
3. Run permitted room photos through local reconstruction, then open the result. Record device, runtime, quality and failure cases. Overlapping photos can yield sparse geometry; unseen areas and historical details cannot be promised.
4. Verify the merged stable scene identities, private media lifecycle and notes on kept scenes. Browser-only reference photos currently do not reconstruct anything.
5. Verify the merged invite/revoke controls with real WorkOS sessions and confirm a second authorized session receives updates.
6. Verify merged scene/era switching with a second genuinely dated scene. Keep recollections and inference distinct from captured evidence.

## Submission phase

Resolve [readiness checks](HACKATHON.md), deploy within free allowances with owner approval and record the live URL. Retain attribution, disclose prototype limits, and obtain approval before submitting. Favor reliable spatial memory and a credible room creation path over unrelated sponsors.
