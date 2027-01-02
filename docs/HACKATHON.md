# Build Break requirements and readiness

Reviewed 2026-12-30 against the [organizer event page](https://luma.com/convex-h7da), [event site](https://buildbreak.sh/) and [organizer guidance](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md). Recheck the live submission form before entering.

## Entry requirements

Use Convex plus at least one listed partner, provide a live app URL and public GitHub repository, and keep a committed `hackathon.md`. The event page explicitly lists the build log as required; follow that stricter instruction even where other guidance calls it recommended. Register on Luma and sign in on the event site. One entry per person/team per week; entries may be edited until closing. The event asks entrants to share their work and tag the partners they used. See the [organizer entry instructions](https://luma.com/convex-h7da).

Organizer guidance defines new projects as started on/after December 14, 2026. This repository's recorded start is December 29, 2026. An image/demo video is optional in the guidance; keep any video at most three minutes. Source imports and working configuration are evidence; packages alone are not. See [log guidance](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/SKILL.md).

## Schedule and eligibility

Week 3 closes January 3, 2027 at 11:59 PM Pacific; Week 4 closes January 10 at 11:59 PM Pacific; Week 5 closes January 15 at 5 PM Pacific. The brief's alternate Week 3 dates are superseded. Entrants must be 18+, solo or teams of at most two. Partner employees/immediate family and certain jurisdictions are excluded; check the organizer's full eligibility terms before entry. Eligibility and registration have not been confirmed for this owner. Source: [organizer schedule and rules](https://luma.com/convex-h7da).

## Repository readiness

| Requirement or check | Status |
| --- | --- |
| Public repository | Confirmed public: [Da0t/afterimage](https://github.com/Da0t/afterimage) |
| Convex plus another partner in code | Convex with WorkOS, AssemblyAI, Photon, Supermemory, Mastra, Composio and Sentry; what each has been verified doing is in [SPONSORS.md](SPONSORS.md) |
| Build log | Present at [hackathon.md](../hackathon.md); current source evidence separated from historical tests |
| Live app | [https://afterimage-memories.vercel.app](https://afterimage-memories.vercel.app) on Vercel Hobby with Convex production; two test accounts signed up and used rooms there on 2027-01-01 |
| Registration and personal eligibility | Owner must confirm before submission |
| Authenticated save/reload and collaboration | Invitations/roles and dated scene persistence merged; owner browser, real HTTP delivery and second-session verification pending |
| Additional sponsor accounts | Several pending; see [status](SPONSORS.md) |
| Photo-to-room demonstration | One photo becomes a room in the browser; 5 real-photo tests pass against the live site (2027-01-02) |
| Submission text | Drafted in [SUBMISSION.md](SUBMISSION.md); the owner submits |
| Demo video | 59 s signed-out walkthrough of the live site with voiceover, recorded 2027-01-02; not uploaded yet. Signed-in video per [DEMO-SCRIPT.md](DEMO-SCRIPT.md) still possible |
| Asset provenance | Lounge attribution retained; ETH3D sample kit has NC-SA restrictions |

This is an implementation/documentation audit, not a guarantee of eligibility, deployment, billing allowances or end-to-end behavior. Do not claim submission readiness until the open checks are resolved.

## Prizes

Read from the event site on 2027-01-01 (its published FAQ and its public `prizes:publishedWeeks` data):

- Each week has **one winning project**. Its prize box holds partner hardware and partner offers, each labelled with the partner that gives it. There is no separate winner for each partner. Week 1 went to "Aloud" and week 2 to "HouseOS", a 3D home planner using nine partners.
- Week 3 box: a Sentry jacket, a Convex Marshall speaker, a WorkOS M5Stack stopwatch and an AssemblyAI voice board (these two per person, teams up to 2), plus offers such as 6 months of Mastra Teams, 3 months of Supermemory Scale, 6 months of Composio Pro, $100 of AssemblyAI credits and $300 from Photon for the winning team.
- Given to every builder, win or not: $100 of credits from each of Photon, Daytona, Revyl and Anchor Browser. Afterimage uses only Photon of these.
- One submission per team per week. The same app can enter later weeks, but a weekly winner cannot win another weekly prize with it; it stays in for the Grand Prize. Winners are announced January 22, 2027. Each partner contacts its winners.

## Project constraints

Zero spending. Local photo-to-room testing and fixes are now authorized. Use the existing signed-in browser and authorized Gmail for account verification; do not substitute a browser profile. Never publish secrets, private media or personal verification details. Label invented recollections, original evidence and inference separately. Obtain owner approval before deployment or submission.

The current [partner reference](https://github.com/waynesutton/buildbreak/blob/main/skills/buildbreak/references/partners.md) includes more than the original eight optional sponsors. There is no requirement to integrate every sponsor. Use useful, source-backed integrations and do not inflate the stack with installed-only dependencies.

## Review evidence

The organizer confirms judges and agents inspect the repo/live app for partner use. No detailed public score weights were found in the sources checked. See [SUBMISSION-CHECKLIST.md](SUBMISSION-CHECKLIST.md) for required evidence, current gaps and our own acceptance gates; these gates are not presented as an official scoring rubric.
