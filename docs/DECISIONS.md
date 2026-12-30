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
Chosen by the owner on December 30, 2026, after rejecting a light version with a drawn room.

- **The room is real and fills the window.** It is a scan, never a drawn model. It fades into the page color where the scan stops, so it has no frame.
- **Words stand at the dark edges.** The open memory is the largest text, bottom left. One panel at a time opens on the right, and the room makes space for it.
- **Picking a memory lights its spot.** The view moves there and the rest of the room dims. With reduced motion, both happen at once.
- **A line of years along the bottom** holds every memory, spaced by the time between them.
- **Scans of the room stand above that line**, each a taller mark with its date or name. The open one is bold. Peach stays with the memory in view.
- **Changing time fades the picture out and in**, and a scene is never shown with the memories of another time.
- **Example memories are invented and always called examples.** Two of them disagree on purpose.
- **The scan is credited on screen.** Its license requires that. See scripts/room-scan/README.md.
- One accent, peach, for the main action and the memory in view. Everything else is neutral. The only gradients keep words readable over the room.
- Instrument Sans for everything. It is bundled, so pages request nothing from a font service.
- Spacing and control sizes are multiples of 4px. Hover changes take 150ms, moving to a memory 900ms.

## Private files
- Files go through Convex HTTP actions instead of Convex's own file addresses. Such an address opens for anyone who has it until the file is deleted, so it could not be taken back from a removed member.
- The browser's copy is confirmed with the backend each time it is used, which rechecks membership without sending the file again.
- An upload that nothing uses within a day is deleted. A feature that starts using photos must mark them with `keepAsset`, and add itself to the check in `removeVersion` in `convex/worlds.ts`.

## Sharing
- **A link is the invitation.** It works once and for seven days, and whoever holds it can use it. The app sends no email and does not know addresses.
- **The backend never holds a working link.** It stores a hash, so a leaked database cannot let anyone in.
- **One owner per room, who cannot leave or be removed.** Handing a room over is not possible yet.
- **Two guest roles**, shown as "Can add memories" and "Can only look".
- **Removing a person keeps their memories and their name on them.** The room's history should not change because someone left.
- **Names are chosen by each person** and are the same in all their rooms.
