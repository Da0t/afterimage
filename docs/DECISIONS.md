# Decisions

## Established direction from the brief
- The spatial scene is the primary interface.
- Originals, recollections and AI inference remain distinct and attributed.
- Prove viewer and reconstruction feasibility before expanding integrations.
- Proposed stack: Next.js, TypeScript, Tailwind, pnpm, Three.js, Spark, Convex, WorkOS, R2 and Atlas.
- Keep the repository private during ideation.

## Pending validation
- Demo room, assets and two eras
- Current provider APIs, pricing and available keys
- Hackathon eligibility, dates and submission requirements
- Reconstruction quality and performance on target devices

The brief is preserved as reference material. Its imperative build instructions do not replace the user's request to ideate before the full build.

## Scope revision after prototype
The owner has no room photos yet and requires zero spending. Keep the synthetic demo explicit. Prioritize reliable spatial notes, corrections and access controls before adding sponsors. A current room captured with permission is the proposed first real feasibility test; historical reconstruction remains unproven. See ROADMAP.md for acceptance checks.

## Interface style
Set by the owner on December 29, 2026.
- One near-black background, one border color, and one accent that marks only the main action on a screen. No gradients, glows, shadows or background blur.
- The room and its memories sit side by side, so no panel floats over the room except a menu someone opened.
- Geist for the interface. Newsreader for titles and for words a person wrote, so a recollection never looks like the app talking. Both fonts are bundled, so pages request nothing from a font service.
- Spacing and control sizes are multiples of 8px. Hover changes take 150ms, and none run under reduced motion.
- Lucide icons at a 1.5px stroke, only where they help someone find or understand a control.
